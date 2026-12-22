import { RateLimiter } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { DEMO_TRIP, KEEP_DEMO, MINUTE } from "./config";
import { DEMO_DETAILS } from "./lib/demoChat";
import { randomToken } from "./lib/token";
import { tripStatus } from "./schema";
import { applyEvent } from "./trips";

const limits = new RateLimiter(components.rateLimiter, {
  startDemo: { kind: "token bucket", rate: 30, period: MINUTE, capacity: 30 },
});

/** Starts a real trip marked as a demo: same rules, faster clock, no messages. */
export const start = mutation({
  args: {},
  returns: v.union(v.null(), v.string()),
  handler: async (ctx) => {
    if (!(await limits.limit(ctx, "startDemo")).ok) return null;
    const shareToken = randomToken();
    const tripId = await ctx.db.insert("trips", {
      ...DEMO_DETAILS, status: "draft", version: 1, extensions: 0, alertCount: 0,
      dueAt: Date.now() + DEMO_TRIP, shareToken, isDemo: true,
    });
    await applyEvent(ctx, tripId, { type: "start" });
    // For demos nobody finishes. Finished ones are deleted the same way.
    await ctx.scheduler.runAfter(KEEP_DEMO, internal.retention.purge, { tripId });
    return shareToken;
  },
});

async function demoTrip(ctx: QueryCtx, token: string) {
  const trip = await ctx.db.query("trips")
    .withIndex("by_shareToken", (q) => q.eq("shareToken", token)).unique();
  return trip?.isDemo ? trip : null;
}

/** Taps a demo button. A real trip's token does nothing here. */
export const tap = mutation({
  args: {
    token: v.string(),
    action: v.union(
      v.literal("safe"), v.literal("more"), v.literal("help"), v.literal("ack"), v.literal("reached"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { token, action }) => {
    const trip = await demoTrip(ctx, token);
    if (!trip) return null;
    const types = { safe: "safe", more: "extend", help: "help", ack: "acknowledge", reached: "reached" } as const;
    // Enough to explore, not enough to keep a demo running forever.
    if (action === "more" && trip.extensions >= 5) return null;
    await applyEvent(ctx, trip._id, { type: types[action] });
    return null;
  },
});

export const view = query({
  args: { token: v.string() },
  returns: v.union(v.null(), v.object({
    trip: v.object({
      shareToken: v.string(), status: tripStatus, alertCount: v.number(),
      dueAt: v.optional(v.number()), graceUntil: v.optional(v.number()),
      alertKind: v.optional(v.union(v.literal("missed"), v.literal("help"))),
      alertedAt: v.optional(v.number()),
    }),
    events: v.array(v.object({ type: v.string(), at: v.number(), dueAt: v.optional(v.number()) })),
  })),
  handler: async (ctx, { token }) => {
    const trip = await demoTrip(ctx, token);
    if (!trip) return null;
    const events = await ctx.db.query("events")
      .withIndex("by_tripId_and_at", (q) => q.eq("tripId", trip._id)).take(60);
    return {
      trip: {
        shareToken: trip.shareToken, status: trip.status, alertCount: trip.alertCount,
        dueAt: trip.dueAt, graceUntil: trip.graceUntil,
        alertKind: trip.alertKind, alertedAt: trip.alertedAt,
      },
      events: events.map(({ type, at, dueAt }) => ({ type, at, dueAt })),
    };
  },
});
