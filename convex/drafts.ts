import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { DRAFT_EXPIRY, KEEP_AFTER_END, VOICE_WAIT } from "./config";
import * as messages from "./lib/messages";
import type { TripDetails } from "./lib/parseTrip";
import { randomToken } from "./lib/token";
import { enqueueMessage } from "./outbox";
import { activeContact, currentDraft } from "./people";

type Trip = Doc<"trips">;

const hasDetails = (d: TripDetails) => Boolean(d.from || d.to || d.vehicle || d.dueAt);

/** Creates or updates the traveller's draft. Nothing is timed until they tap Start. */
export async function saveDraft(
  ctx: MutationCtx, userId: Id<"users">, details: TripDetails,
  voice?: { fileId: string; sentAt: number },
): Promise<Trip> {
  const existing = await currentDraft(ctx, userId);
  const onlyTime = !voice && details.dueAt && !details.from && !details.to && !details.vehicle;
  const fields = {
    from: details.from, to: details.to, vehicle: details.vehicle, dueAt: details.dueAt,
    voiceFileId: voice?.fileId, voiceSentAt: voice?.sentAt, transcript: undefined,
  };
  let id: Id<"trips">;
  let version = 1;
  if (existing) {
    id = existing._id;
    version = existing.version + 1;
    await ctx.db.patch("trips", id, { version, ...(onlyTime ? { dueAt: details.dueAt } : fields) });
  } else {
    id = await ctx.db.insert("trips", {
      userId, status: "draft", version, extensions: 0, alertCount: 0,
      shareToken: randomToken(), isDemo: false, ...fields,
    });
  }
  await ctx.scheduler.runAfter(DRAFT_EXPIRY, internal.timers.fire, {
    tripId: id, event: "expireDraft", version,
  });
  return (await ctx.db.get("trips", id))!;
}

export const draftMessage = (draft: Trip, user: Doc<"users">, contactName: string) =>
  draft.dueAt && draft.dueAt > Date.now()
    ? messages.confirm(draft, contactName, user.timeZone)
    : messages.missingTime(draft);

/** Saves a voice note as a draft and starts reading it. */
export async function startVoice(
  ctx: MutationCtx, userId: Id<"users">, voice: { fileId: string; sentAt: number },
) {
  const { _id: tripId, version } = await saveDraft(ctx, userId, {}, voice);
  await ctx.scheduler.runAfter(0, internal.voice.read, { tripId, version });
  // If the reader crashes, this still asks them to type.
  await ctx.scheduler.runAfter(VOICE_WAIT, internal.drafts.finishVoice, { tripId, version, result: null });
}

export const voiceJob = internalQuery({
  args: { tripId: v.id("trips"), version: v.number() },
  handler: async (ctx, { tripId, version }) => {
    const trip = await ctx.db.get("trips", tripId);
    if (trip?.status !== "draft" || trip.version !== version || !trip.voiceFileId || !trip.userId) return null;
    const user = await ctx.db.get("users", trip.userId);
    return user && { fileId: trip.voiceFileId, sentAt: trip.voiceSentAt ?? trip._creationTime, timeZone: user.timeZone };
  },
});

/** Shows the confirm screen, or asks them to type. Old results are ignored. */
export const finishVoice = internalMutation({
  args: {
    tripId: v.id("trips"),
    version: v.number(),
    result: v.union(v.null(), v.object({
      transcript: v.string(),
      from: v.optional(v.string()), to: v.optional(v.string()),
      vehicle: v.optional(v.string()), dueAt: v.optional(v.number()),
    })),
  },
  returns: v.null(),
  handler: async (ctx, { tripId, version, result }) => {
    const trip = await ctx.db.get("trips", tripId);
    if (trip?.status !== "draft" || trip.version !== version || !trip.userId) return null;
    const user = await ctx.db.get("users", trip.userId);
    if (!user) return null;
    const reply = (message: messages.Message) =>
      enqueueMessage(ctx, { key: `${tripId}:voice:${version}`, chatId: user.chatId, kind: "reply", tripId }, message);

    const next = version + 1;
    if (!result || !hasDetails(result)) {
      await ctx.db.patch("trips", tripId, { status: "cancelled", version: next, endedAt: Date.now() });
      await ctx.scheduler.runAfter(KEEP_AFTER_END, internal.retention.purge, { tripId });
      await reply(messages.voiceNotUnderstood());
      return null;
    }
    await ctx.db.patch("trips", tripId, { ...result, version: next });
    await ctx.scheduler.runAfter(DRAFT_EXPIRY, internal.timers.fire, {
      tripId, event: "expireDraft", version: next,
    });
    const contact = await activeContact(ctx, user._id);
    await reply(contact
      ? draftMessage((await ctx.db.get("trips", tripId))!, user, contact.name)
      : messages.welcome());
    return null;
  },
});
