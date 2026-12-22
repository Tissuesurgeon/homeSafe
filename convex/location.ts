import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { HOUR } from "./config";
import { loadPeople } from "./people";

/**
 * The traveller's last known point. Only the newest is kept. Saving one never
 * touches a trip's status, version or timers.
 */
const limits = new RateLimiter(components.rateLimiter, {
  // The page sends one every 15 seconds.
  location: { kind: "token bucket", rate: 8, period: MINUTE, capacity: 12 },
});

export const pointArgs = { lat: v.number(), lng: v.number(), age: v.number() };
/** stop: the page should stop reading the location. */
export const pointResult = v.union(v.literal("ok"), v.literal("skipped"), v.literal("stop"));

const isOpen = (trip: Doc<"trips">) => ["active", "checking", "alerted"].includes(trip.status);

/** Points can arrive out of order, from the page or from Telegram. The newest wins. */
export async function saveLocation(
  ctx: MutationCtx, trip: Doc<"trips">, point: { lat: number; lng: number; at: number },
) {
  if (point.at >= (trip.lastLocation?.at ?? 0)) await ctx.db.patch("trips", trip._id, { lastLocation: point });
}

/** Checks a point sent by one of our pages. `age` is how old the phone says it is, in ms. */
export async function receivePoint(
  ctx: MutationCtx, trip: Doc<"trips"> | null, { lat, lng, age }: { lat: number; lng: number; age: number },
): Promise<"ok" | "skipped" | "stop"> {
  if (!trip || !isOpen(trip)) return "stop";
  const possible = Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && age >= 0 && age <= HOUR;
  if (!possible) return "skipped"; // also catches NaN
  if (!(await limits.limit(ctx, "location", { key: trip._id })).ok) return "skipped";
  // Five decimals is about a metre.
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  await saveLocation(ctx, trip, { lat: round(lat), lng: round(lng), at: Date.now() - age });
  return "ok";
}

const byToken = async (ctx: QueryCtx, token: string) =>
  token.length === 32
    ? await ctx.db.query("trips").withIndex("by_locationToken", (q) => q.eq("locationToken", token)).unique()
    : null;

/** Never returns the point itself, so the link can't be used to find anyone. */
export const get = query({
  args: { token: v.string() },
  returns: v.union(v.null(), v.object({ contactName: v.string(), ended: v.boolean() })),
  handler: async (ctx, { token }) => {
    const trip = await byToken(ctx, token);
    if (!trip) return null;
    const { contact } = await loadPeople(ctx, trip);
    return { contactName: contact?.name ?? "Your contact", ended: !isOpen(trip) };
  },
});

export const send = mutation({
  args: { token: v.string(), ...pointArgs },
  returns: pointResult,
  handler: async (ctx, { token, ...point }) => await receivePoint(ctx, await byToken(ctx, token), point),
});
