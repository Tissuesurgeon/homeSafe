import { v } from "convex/values";
import { query } from "./_generated/server";
import { DEFAULT_TIME_ZONE } from "./config";
import { DEMO_TRAVELLER } from "./lib/demoChat";
import { callFor } from "./live";
import { tripStatus } from "./schema";

/**
 * Everything the trip page shows, and nothing else. Anyone with the link can
 * call this, so it never returns an ID, a chat, a transcript or the contact.
 */
export const get = query({
  args: { token: v.string() },
  returns: v.union(v.null(), v.object({
    name: v.string(),
    timeZone: v.string(),
    status: tripStatus,
    from: v.optional(v.string()),
    to: v.optional(v.string()),
    vehicle: v.optional(v.string()),
    dueAt: v.optional(v.number()),
    graceUntil: v.optional(v.number()),
    alertKind: v.optional(v.union(v.literal("missed"), v.literal("help"))),
    live: v.optional(v.boolean()),
    alertedAt: v.optional(v.number()),
    acknowledgedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    lastLocation: v.optional(v.object({ lat: v.number(), lng: v.number(), at: v.number() })),
  })),
  handler: async (ctx, { token }) => {
    if (token.length !== 32) return null;
    const trip = await ctx.db.query("trips")
      .withIndex("by_shareToken", (q) => q.eq("shareToken", token)).unique();
    if (!trip || trip.purgedAt || trip.status === "draft") return null;
    const user = trip.userId ? await ctx.db.get("users", trip.userId) : null;
    if (!user && !trip.isDemo) return null;
    const call = trip.alertKind === "help" ? await callFor(ctx, trip._id) : null;
    return {
      live: call && !trip.endedAt ? true : undefined,
      name: user?.name ?? DEMO_TRAVELLER,
      timeZone: user?.timeZone ?? DEFAULT_TIME_ZONE,
      status: trip.status,
      from: trip.from, to: trip.to, vehicle: trip.vehicle,
      dueAt: trip.dueAt, graceUntil: trip.graceUntil, alertKind: trip.alertKind,
      alertedAt: trip.alertedAt, acknowledgedAt: trip.acknowledgedAt, endedAt: trip.endedAt,
      // Once they're safe, nobody needs to know where they were.
      lastLocation: trip.endedAt ? undefined : trip.lastLocation,
    };
  },
});
