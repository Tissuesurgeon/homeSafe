import { RateLimiter, SECOND } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { KEEP_SOUND, LIVE_MAX, MAX_RINGS, RING_EVERY } from "./config";
import * as messages from "./lib/messages";
import { randomToken } from "./lib/token";
import { pointArgs, pointResult, receivePoint } from "./location";
import { enqueueMessage } from "./outbox";
import { loadPeople } from "./people";

/**
 * Live sound after a help request. The traveller's link can only send and the
 * contact's can only listen. Nothing here can change a trip or hold up an alert.
 */
const limits = new RateLimiter(components.rateLimiter, {
  // One piece a second, with room to catch up after a weak signal.
  sound: { kind: "token bucket", rate: 3, period: SECOND, capacity: 40 },
});
/** One second is about 8 KB. */
const MAX_PIECE = 10_000;
const TOKEN_LENGTH = 32;

export const callFor = (ctx: QueryCtx, tripId: Id<"trips">) =>
  ctx.db.query("calls").withIndex("by_tripId", (q) => q.eq("tripId", tripId)).first();

/** Makes the two secret links. Called with the help request, in the same save. */
export async function createCall(ctx: MutationCtx, tripId: Id<"trips">) {
  const id = await ctx.db.insert("calls", {
    tripId, micToken: randomToken(), listenToken: randomToken(), nextSeq: 0, rings: 0,
  });
  return (await ctx.db.get("calls", id))!;
}

async function deleteSound(ctx: MutationCtx, callId: Id<"calls">) {
  const rows = await ctx.db.query("sound")
    .withIndex("by_callId_and_seq", (q) => q.eq("callId", callId)).take(400);
  for (const row of rows) await ctx.db.delete("sound", row._id);
}

export async function endCall(ctx: MutationCtx, tripId: Id<"trips">) {
  const call = await callFor(ctx, tripId);
  if (!call || call.endedAt) return;
  await ctx.db.patch("calls", call._id, { endedAt: Date.now() });
  await deleteSound(ctx, call._id);
}

export async function deleteCall(ctx: MutationCtx, tripId: Id<"trips">) {
  const call = await callFor(ctx, tripId);
  if (!call) return;
  await deleteSound(ctx, call._id);
  await ctx.db.delete("calls", call._id);
}

const byMic = async (ctx: QueryCtx, token: string) =>
  token.length === TOKEN_LENGTH
    ? await ctx.db.query("calls").withIndex("by_micToken", (q) => q.eq("micToken", token)).unique()
    : null;
const byListen = async (ctx: QueryCtx, token: string) =>
  token.length === TOKEN_LENGTH
    ? await ctx.db.query("calls").withIndex("by_listenToken", (q) => q.eq("listenToken", token)).unique()
    : null;

// The traveller's page

export const mic = query({
  args: { token: v.string() },
  returns: v.union(v.null(), v.object({
    contactName: v.string(), ended: v.boolean(), listenerAt: v.optional(v.number()),
  })),
  handler: async (ctx, { token }) => {
    const call = await byMic(ctx, token);
    const trip = call && (await ctx.db.get("trips", call.tripId));
    if (!trip) return null;
    const { contact } = await loadPeople(ctx, trip);
    return {
      contactName: contact?.name ?? "Your contact", ended: Boolean(call.endedAt), listenerAt: call.listenerAt,
    };
  },
});

/** Turns the microphone link on for up to 30 minutes. */
export const start = mutation({
  args: { token: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { token }) => {
    const call = await byMic(ctx, token);
    if (!call || call.endedAt) return false;
    await ctx.db.patch("calls", call._id, { until: Date.now() + LIVE_MAX, stoppedAt: undefined });
    return true;
  },
});

/** Someone who already allowed their location keeps sending it while the sound is on. */
export const locate = mutation({
  args: { token: v.string(), ...pointArgs },
  returns: pointResult,
  handler: async (ctx, { token, ...point }) => {
    const call = await byMic(ctx, token);
    return await receivePoint(ctx, call && !call.endedAt ? await ctx.db.get("trips", call.tripId) : null, point);
  },
});

export const push = mutation({
  args: { token: v.string(), bytes: v.bytes() },
  // stop: the page should turn the microphone off.
  returns: v.union(v.literal("ok"), v.literal("skipped"), v.literal("stop")),
  handler: async (ctx, { token, bytes }) => {
    const call = await byMic(ctx, token);
    const now = Date.now();
    if (!call || call.endedAt || call.stoppedAt || !call.until || call.until < now) return "stop";
    if (bytes.byteLength < 100 || bytes.byteLength > MAX_PIECE) return "skipped";
    if (!(await limits.limit(ctx, "sound", { key: call._id })).ok) return "skipped";

    await ctx.db.insert("sound", { callId: call._id, seq: call.nextSeq, bytes, at: now });
    await ctx.db.patch("calls", call._id, {
      nextSeq: call.nextSeq + 1, lastSoundAt: now, startedAt: call.startedAt ?? now,
    });
    // Only tell the contact once there is really something to hear.
    if (!call.startedAt) await ctx.scheduler.runAfter(0, internal.live.ring, { callId: call._id });

    const old = await ctx.db.query("sound")
      .withIndex("by_callId_and_seq", (q) => q.eq("callId", call._id)).take(3);
    for (const row of old) if (row.at < now - KEEP_SOUND) await ctx.db.delete("sound", row._id);
    return "ok";
  },
});

export const stop = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    const call = await byMic(ctx, token);
    if (!call || call.endedAt) return null;
    await ctx.db.patch("calls", call._id, { stoppedAt: Date.now() });
    await deleteSound(ctx, call._id);
    return null;
  },
});

// The contact's page

export const listen = query({
  args: { token: v.string() },
  returns: v.union(v.null(), v.object({
    name: v.string(), ended: v.boolean(), stopped: v.boolean(), safe: v.boolean(),
    startedAt: v.optional(v.number()), lastSoundAt: v.optional(v.number()),
    from: v.optional(v.string()), to: v.optional(v.string()), vehicle: v.optional(v.string()),
    lastLocation: v.optional(v.object({ lat: v.number(), lng: v.number(), at: v.number() })),
  })),
  handler: async (ctx, { token }) => {
    const call = await byListen(ctx, token);
    const trip = call && (await ctx.db.get("trips", call.tripId));
    const user = trip?.userId ? await ctx.db.get("users", trip.userId) : null;
    if (!call || !trip || !user) return null;
    const live = !call.endedAt;
    return {
      name: user.name, ended: !live, stopped: Boolean(call.stoppedAt), safe: trip.status === "safe",
      startedAt: call.startedAt, lastSoundAt: call.lastSoundAt,
      from: live ? trip.from : undefined, to: live ? trip.to : undefined,
      vehicle: live ? trip.vehicle : undefined, lastLocation: live ? trip.lastLocation : undefined,
    };
  },
});

/** Sound after the last piece the page has. Without one, starts from the newest. */
export const pieces = query({
  args: { token: v.string(), after: v.union(v.null(), v.number()) },
  returns: v.array(v.object({ seq: v.number(), bytes: v.bytes() })),
  handler: async (ctx, { token, after }) => {
    const call = await byListen(ctx, token);
    if (!call || call.endedAt) return [];
    const rows: Doc<"sound">[] = after === null
      ? (await ctx.db.query("sound")
          .withIndex("by_callId_and_seq", (q) => q.eq("callId", call._id)).order("desc").take(2)).reverse()
      : await ctx.db.query("sound")
          .withIndex("by_callId_and_seq", (q) => q.eq("callId", call._id).gt("seq", after)).take(30);
    return rows.map(({ seq, bytes }) => ({ seq, bytes }));
  },
});

/** The contact's page says it is still listening. */
export const heard = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    const call = await byListen(ctx, token);
    if (call && !call.endedAt) await ctx.db.patch("calls", call._id, { listenerAt: Date.now() });
    return null;
  },
});

/** Buzzes the contact, up to three times, until they answer. */
export const ring = internalMutation({
  args: { callId: v.id("calls") },
  returns: v.null(),
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get("calls", callId);
    if (!call || call.endedAt || call.stoppedAt || call.listenerAt || call.rings >= MAX_RINGS) return null;
    const trip = await ctx.db.get("trips", call.tripId);
    const { user, contact } = trip ? await loadPeople(ctx, trip) : { user: null, contact: null };
    if (trip?.status !== "alerted" || !user || contact?.status !== "active") return null;
    const rings = call.rings + 1;
    await ctx.db.patch("calls", callId, { rings });
    await enqueueMessage(
      ctx,
      { key: `${trip._id}:contact:live:${rings}`, chatId: contact.chatId, kind: "live", tripId: trip._id },
      messages.liveNow(user.name, call.listenToken),
    );
    if (rings < MAX_RINGS) await ctx.scheduler.runAfter(RING_EVERY, internal.live.ring, { callId });
    return null;
  },
});
