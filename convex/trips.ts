import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { KEEP_AFTER_END, KEEP_DEMO, timingsFor } from "./config";
import { callFor, createCall, endCall } from "./live";
import * as messages from "./lib/messages";
import { randomToken } from "./lib/token";
import { dropUnsentAlerts, dropUnsentNews, enqueueMessage } from "./outbox";
import { activeContact, loadPeople } from "./people";

type Trip = Doc<"trips">;

export const timerEvent = v.union(
  v.literal("expireDraft"),
  v.literal("checkIn"),
  v.literal("nudge"),
  v.literal("graceEnd"),
  v.literal("repeatAlert"),
);

export type TripEvent =
  | { type: "start" | "checkIn" | "nudge" | "graceEnd" | "expireDraft" }
  | { type: "safe" | "cancel" | "help" | "acknowledge" | "reached" }
  | { type: "extend"; messageId?: number }
  | { type: "repeatAlert"; alertCount: number };

export type Outcome = "done" | "ignored" | "noContact" | "timePassed";

/**
 * The only place a trip's status changes. Buttons, typed commands, timers, the
 * sweep and the web demo all come through here, inside one mutation, so the
 * new status, its timers and its messages are saved together or not at all.
 *
 * Timers pass the version they were made for and do nothing if it is old.
 */
export async function applyEvent(
  ctx: MutationCtx, tripId: Id<"trips">, event: TripEvent, expectedVersion?: number,
): Promise<Outcome> {
  const trip = await ctx.db.get("trips", tripId);
  if (!trip) return "ignored";
  if (expectedVersion !== undefined && expectedVersion !== trip.version) return "ignored";

  const now = Date.now();
  const timings = timingsFor(trip);
  const version = trip.version + 1;
  const running = trip.status === "active" || trip.status === "checking";
  const { user, contact } = await loadPeople(ctx, trip);
  const contactName = contact?.name ?? "your contact";

  const update = async (fields: Partial<Trip>): Promise<Trip> => {
    await ctx.db.patch("trips", tripId, fields);
    return { ...trip, ...fields };
  };
  const log = (type: string, dueAt?: number) =>
    ctx.db.insert("events", { tripId, type, at: now, ...(dueAt ? { dueAt } : {}) });
  const purgeLater = () =>
    ctx.scheduler.runAfter(trip.isDemo ? KEEP_DEMO : KEEP_AFTER_END, internal.retention.purge, { tripId });
  const timer = (
    at: number, name: "checkIn" | "nudge" | "graceEnd" | "repeatAlert",
    forVersion: number, alertCount?: number,
  ) => ctx.scheduler.runAt(at, internal.timers.fire, { tripId, event: name, version: forVersion, alertCount });
  const tellUser = async (label: string, message: messages.Message) => {
    if (user) {
      await enqueueMessage(ctx, { key: `${tripId}:user:${label}`, chatId: user.chatId, kind: "update", tripId }, message);
    }
  };
  const tellContact = async (label: string, kind: string, message: messages.Message) => {
    if (contact) {
      await enqueueMessage(ctx, { key: `${tripId}:contact:${label}`, chatId: contact.chatId, kind, tripId }, message);
    }
  };

  /** Ordinary news for the contact. Returns their name if they're being told. */
  const tellNews = async (label: string, to: typeof contact, message: (userName: string) => messages.Message) => {
    await dropUnsentNews(ctx, tripId);
    if (!user || to?.status !== "active" || trip.isDemo) return undefined;
    await enqueueMessage(
      ctx, { key: `${tripId}:contact:${label}`, chatId: to.chatId, kind: "news", tripId }, message(user.name),
    );
    return to.name;
  };

  switch (event.type) {
    case "start": {
      if (trip.status !== "draft" || !trip.dueAt) return "ignored";
      if (trip.dueAt <= now) return "timePassed";
      let contactId = trip.contactId;
      let told = contact;
      if (!trip.isDemo) {
        const active = trip.userId ? await activeContact(ctx, trip.userId) : null;
        if (!active) return "noContact";
        contactId = active._id;
        told = active;
      }
      const started = await update({
        status: "active", version, contactId, graceUntil: trip.dueAt + timings.grace,
        locationToken: trip.isDemo ? undefined : randomToken(),
      });
      await log("started", trip.dueAt);
      await timer(trip.dueAt, "checkIn", version);
      if (user) {
        await tellUser(`${version}:started`, messages.tripRunning(started, told?.name ?? contactName, user.timeZone));
        await tellNews(`${version}:started`, told, (name) => messages.contactTripStarted(started, name, user.timeZone));
      }
      return "done";
    }

    case "expireDraft":
      if (trip.status !== "draft") return "ignored";
      await update({ status: "cancelled", version, endedAt: now });
      await log("expired");
      await purgeLater();
      return "done";

    case "checkIn": {
      if (trip.status !== "active") return "ignored";
      const graceUntil = now + timings.grace;
      const checking = await update({ status: "checking", version, graceUntil, nudgedAt: undefined });
      await log("checkIn");
      await timer(now + timings.nudgeAfter, "nudge", version);
      await timer(graceUntil, "graceEnd", version);
      await tellUser(`${version}:checkIn`, messages.checkIn(checking));
      return "done";
    }

    case "nudge":
      if (trip.status !== "checking" || trip.nudgedAt) return "ignored";
      await update({ nudgedAt: now });
      await log("nudge");
      await tellUser(`${trip.version}:nudge`, messages.nudge(trip, contactName));
      return "done";

    case "extend": {
      if (!running || !trip.dueAt) return "ignored";
      // A double tap on one button is one extension.
      if (event.messageId !== undefined && event.messageId === trip.lastExtendMessageId) return "ignored";
      const dueAt = Math.max(now, trip.dueAt) + timings.extension;
      const extended = await update({
        status: "active", version, dueAt, graceUntil: dueAt + timings.grace,
        nudgedAt: undefined, extensions: trip.extensions + 1,
        ...(event.messageId !== undefined ? { lastExtendMessageId: event.messageId } : {}),
      });
      await log("extended", dueAt);
      await timer(dueAt, "checkIn", version);
      if (user) {
        await tellUser(`${version}:extended`, messages.tripExtended(extended, user.timeZone));
        await tellNews(`${version}:extended`, contact, (name) => messages.contactTripExtended(extended, name, user.timeZone));
      }
      return "done";
    }

    case "help":
    case "graceEnd": {
      if (event.type === "help" ? !running : trip.status !== "checking") return "ignored";
      const nextAlertAt = now + timings.repeatAlertEvery;
      await dropUnsentNews(ctx, tripId);
      const alerted = await update({
        status: "alerted", version, alertKind: event.type === "help" ? "help" : "missed",
        alertedAt: now, alertCount: 1, nextAlertAt,
      });
      await log(event.type === "help" ? "helpAlert" : "missedAlert");
      const reachable = contact?.status === "active" && user;
      const call = event.type === "help" && reachable && !trip.isDemo ? await createCall(ctx, tripId) : null;
      if (trip.isDemo || reachable) {
        if (user) {
          await tellContact(`${version}:alert:1`, "alert", messages.alert(alerted, user.name, user.timeZone, now, call?.listenToken));
        }
        await tellUser(`${version}:alerting`, messages.alerting(alerted, contactName, call?.micToken));
        await timer(nextAlertAt, "repeatAlert", version, 1);
      } else {
        await update({ nextAlertAt: undefined });
        await tellUser(`${version}:noContact`, messages.alertNotDelivered(alerted, contactName, false));
      }
      return "done";
    }

    case "repeatAlert": {
      if (
        trip.status !== "alerted" || trip.acknowledgedAt ||
        trip.alertCount !== event.alertCount || trip.alertCount >= timings.maxAlerts
      ) return "ignored";
      if (!trip.isDemo && contact?.status !== "active") {
        // They were told when the contact was lost. Stop trying.
        await update({ nextAlertAt: undefined });
        return "ignored";
      }
      const alertCount = trip.alertCount + 1;
      const nextAlertAt = alertCount < timings.maxAlerts ? now + timings.repeatAlertEvery : undefined;
      const repeated = await update({ alertCount, nextAlertAt });
      await log("repeatAlert");
      if (user) {
        await tellContact(
          `${trip.version}:alert:${alertCount}`, "alert",
          messages.alert(repeated, user.name, user.timeZone, now, (await callFor(ctx, tripId))?.listenToken),
        );
      }
      if (nextAlertAt) await timer(nextAlertAt, "repeatAlert", trip.version, alertCount);
      return "done";
    }

    case "acknowledge": {
      if (trip.status !== "alerted" || trip.acknowledgedAt) return "ignored";
      const seen = await update({ acknowledgedAt: now, nextAlertAt: undefined });
      await log("acknowledged");
      const call = await callFor(ctx, tripId);
      await dropUnsentAlerts(ctx, tripId);
      await tellUser("acknowledged", messages.acknowledged(seen, contactName, call?.micToken));
      if (user) await tellContact("onIt", "update", messages.contactOnIt(seen, user.name, call?.listenToken));
      return "done";
    }

    case "safe":
    case "reached": {
      const alerted = trip.status === "alerted";
      if (!alerted && (event.type === "reached" || !running)) return "ignored";
      await update({ status: "safe", version, endedAt: now, nextAlertAt: undefined });
      await log(event.type === "reached" ? "reached" : "safe");
      await purgeLater();
      if (!alerted) {
        await tellUser("safe", messages.safeHome(await tellNews("home", contact, messages.contactTripHome)));
        return "done";
      }
      await dropUnsentAlerts(ctx, tripId, true);
      await endCall(ctx, tripId);
      if (user) await tellContact("allClear", "allClear", messages.allClearContact(user.name));
      await tellUser("allClear", messages.allClearUser(contactName, event.type === "reached"));
      return "done";
    }

    case "cancel":
      if (trip.status !== "draft" && !running) return "ignored";
      await update({ status: "cancelled", version, endedAt: now });
      await log("cancelled");
      await purgeLater();
      // A draft was never announced.
      await tellUser("cancelled", messages.tripCancelled(
        running ? await tellNews("cancelled", contact, messages.contactTripCancelled) : undefined,
      ));
      return "done";
  }
}
