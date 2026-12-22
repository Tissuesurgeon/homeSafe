import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { deleteCall } from "./live";
import { eraseTrip } from "./privacy";

/**
 * Deletes what a finished trip knew about someone, and closes its page.
 * Demo trips are removed completely.
 */
export const purge = internalMutation({
  args: { tripId: v.id("trips") },
  returns: v.null(),
  handler: async (ctx, { tripId }) => {
    const trip = await ctx.db.get("trips", tripId);
    if (!trip) return null;
    // An abandoned demo never ends by itself. A real open trip is left alone.
    if (!trip.endedAt && !trip.isDemo) return null;
    if (trip.isDemo) {
      await eraseTrip(ctx, tripId);
      return null;
    }
    const outbox = await ctx.db.query("outbox")
      .withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(500);
    for (const row of outbox) await ctx.db.delete("outbox", row._id);
    await deleteCall(ctx, tripId);
    await ctx.db.patch("trips", tripId, {
      from: undefined, to: undefined, vehicle: undefined, voiceFileId: undefined,
      transcript: undefined, lastLocation: undefined, locationToken: undefined, purgedAt: Date.now(),
    });
    return null;
  },
});
