import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { MAX_ORDINARY_ATTEMPTS, RETRY_DELAYS, SEND_LEASE } from "./config";
import { markContactUnreachable } from "./contacts";
import { callFor } from "./live";
import * as messages from "./lib/messages";
import { loadPeople } from "./people";

type Payload = NonNullable<Doc<"outbox">["payload"]>;

/** Queues a message once per key. Mutations never send anything themselves. */
export async function enqueue(
  ctx: MutationCtx,
  row: { key: string; chatId: string; kind: string; tripId?: Id<"trips">; payload: Payload },
) {
  if (row.tripId) {
    const trip = await ctx.db.get("trips", row.tripId);
    // Demo trips never message anyone, whatever the caller asked for.
    if (!trip || trip.isDemo) return;
  }
  const existing = await ctx.db
    .query("outbox").withIndex("by_key", (q) => q.eq("key", row.key)).first();
  if (existing) return;
  const id = await ctx.db.insert("outbox", {
    ...row, status: "pending", attempts: 0, nextTryAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.outboxNode.send, { id });
}

export async function enqueueMessage(
  ctx: MutationCtx,
  row: { key: string; chatId: string; kind: string; tripId?: Id<"trips"> },
  message: messages.Message,
) {
  await enqueue(ctx, {
    ...row, payload: {
      method: "sendMessage", params: messages.toParams(message), plain: messages.toPlainParams(message),
    },
  });
}

/** Stops alerts that haven't gone out yet, once they're no longer wanted. */
export async function dropUnsentAlerts(ctx: MutationCtx, tripId: Id<"trips">, tripEnded = false) {
  await dropUnsent(ctx, tripId, tripEnded ? ["alert", "alertVoice", "live"] : ["alert", "alertVoice"]);
}

/** Old news about a trip, such as a start or a new time, mustn't arrive after newer news. */
export const dropUnsentNews = (ctx: MutationCtx, tripId: Id<"trips">) => dropUnsent(ctx, tripId, ["news"]);

async function dropUnsent(ctx: MutationCtx, tripId: Id<"trips">, kinds: string[]) {
  const rows = await ctx.db
    .query("outbox").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(500);
  for (const row of rows) {
    if (row.status === "pending" && kinds.includes(row.kind)) {
      await ctx.db.patch("outbox", row._id, {
        status: "failed", payload: undefined, lastError: "No longer needed",
      });
    }
  }
}

/** Takes a message for sending. Returns null if there is nothing to do. */
export const claim = internalMutation({
  args: { id: v.id("outbox") },
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get("outbox", id);
    const now = Date.now();
    if (!row?.payload || row.status !== "pending" || row.nextTryAt > now) return null;
    const attempt = row.attempts + 1;
    await ctx.db.patch("outbox", id, {
      status: "sending", attempts: attempt, nextTryAt: now + SEND_LEASE,
    });
    return { attempt, chatId: row.chatId, kind: row.kind, payload: row.payload };
  },
});

/** Finds the row only if this attempt is still the current one. */
async function currentAttempt(ctx: MutationCtx, id: Id<"outbox">, attempt: number) {
  const row = await ctx.db.get("outbox", id);
  return row && row.status === "sending" && row.attempts === attempt ? row : null;
}

export const recordSent = internalMutation({
  args: { id: v.id("outbox"), attempt: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, attempt }) => {
    const row = await currentAttempt(ctx, id, attempt);
    if (!row) return null;
    await ctx.db.patch("outbox", id, {
      status: "sent", payload: undefined, lastError: undefined,
    });
    if (row.kind === "alert" && row.tripId) {
      const trip = await ctx.db.get("trips", row.tripId);
      if (trip?.status !== "alerted") return null;
      const { user, contact } = await loadPeople(ctx, trip);
      if (!user || !contact) return null;
      // Only now is it true that the contact has been alerted.
      await enqueueMessage(
        ctx,
        { key: `${trip._id}:alertDelivered`, chatId: user.chatId, kind: "update", tripId: trip._id },
        messages.alertDelivered(trip, contact.name, (await callFor(ctx, trip._id))?.micToken),
      );
      if (trip.voiceFileId) {
        await enqueue(ctx, {
          key: `${trip._id}:alertVoice`, chatId: row.chatId, kind: "alertVoice", tripId: trip._id,
          payload: {
            method: "sendVoice",
            params: { voice: trip.voiceFileId, caption: `${user.name}'s voice note from before the trip` },
          },
        });
      }
    }
    return null;
  },
});

export const recordFailure = internalMutation({
  args: {
    id: v.id("outbox"),
    attempt: v.number(),
    // blocked: the person blocked the bot. rejected: Telegram will never accept it.
    reason: v.union(v.literal("blocked"), v.literal("rejected"), v.literal("retry")),
    retryAfterMs: v.optional(v.number()),
    error: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { id, attempt, reason, retryAfterMs, error }) => {
    const row = await currentAttempt(ctx, id, attempt);
    if (!row) return null;
    const trip = row.tripId ? await ctx.db.get("trips", row.tripId) : null;
    const isAlert = row.kind === "alert";
    const alertWanted = isAlert && trip?.status === "alerted" && !trip.acknowledgedAt;
    const retrying =
      reason === "retry" && (isAlert ? alertWanted : attempt < MAX_ORDINARY_ATTEMPTS);

    if (retrying) {
      const delay = Math.max(
        RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length) - 1], retryAfterMs ?? 0,
      );
      await ctx.db.patch("outbox", id, {
        status: "pending", nextTryAt: Date.now() + delay, lastError: error,
      });
      await ctx.scheduler.runAfter(delay, internal.outboxNode.send, { id });
    } else {
      await ctx.db.patch("outbox", id, { status: "failed", payload: undefined, lastError: error });
    }

    if (reason === "blocked") {
      await markContactUnreachable(ctx, row.chatId, "blocked");
    }
    // One quick blip is normal. From the second failure, tell the traveller.
    if (alertWanted && trip && (!retrying || attempt >= 2)) {
      const { user, contact } = await loadPeople(ctx, trip);
      if (user) {
        await enqueueMessage(
          ctx,
          {
            key: `${trip._id}:alertNotDelivered:${retrying}`,
            chatId: user.chatId, kind: "update", tripId: trip._id,
          },
          messages.alertNotDelivered(trip, contact?.name ?? "your contact", retrying),
        );
      }
    }
    return null;
  },
});
