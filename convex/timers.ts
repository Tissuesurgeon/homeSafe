import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { DRAFT_EXPIRY, KEEP_AFTER_END, KEEP_SOUND, MINUTE, SECOND_LOOK, timingsFor } from "./config";
import { applyEvent, timerEvent } from "./trips";

/** Every timer lands here. An out-of-date one changes nothing. */
export const fire = internalMutation({
  args: {
    tripId: v.id("trips"), event: timerEvent, version: v.number(), alertCount: v.optional(v.number()),
  },
  returns: v.string(),
  handler: async (ctx, { tripId, event, version, alertCount }) =>
    await applyEvent(
      ctx, tripId,
      event === "repeatAlert" ? { type: event, alertCount: alertCount ?? 0 } : { type: event },
      version,
    ),
});

const BATCH = 100;

/**
 * Runs every minute and catches anything a timer missed. Each trip gets its
 * own mutation, so one bad row can't hold up the others.
 */
export const sweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const fire = (args: {
      tripId: (typeof due)[number]["_id"]; event: "checkIn" | "graceEnd" | "nudge" | "repeatAlert" | "expireDraft";
      version: number; alertCount?: number;
    }) => ctx.scheduler.runAfter(0, internal.timers.fire, args);

    const due = await ctx.db.query("trips")
      .withIndex("by_status_and_dueAt", (q) => q.eq("status", "active").gt("dueAt", 0).lte("dueAt", now))
      .take(BATCH);
    for (const t of due) await fire({ tripId: t._id, event: "checkIn", version: t.version });

    const waiting = await ctx.db.query("trips")
      .withIndex("by_status_and_graceUntil", (q) => q.eq("status", "checking"))
      .take(BATCH);
    for (const t of waiting) {
      const { grace, nudgeAfter } = timingsFor(t);
      if (t.graceUntil! <= now) {
        await fire({ tripId: t._id, event: "graceEnd", version: t.version });
      } else if (!t.nudgedAt && t.graceUntil! - grace + nudgeAfter <= now) {
        await fire({ tripId: t._id, event: "nudge", version: t.version });
      }
    }

    const unanswered = await ctx.db.query("trips")
      .withIndex("by_status_and_nextAlertAt", (q) =>
        q.eq("status", "alerted").gt("nextAlertAt", 0).lte("nextAlertAt", now))
      .take(BATCH);
    for (const t of unanswered) {
      await fire({ tripId: t._id, event: "repeatAlert", version: t.version, alertCount: t.alertCount });
    }

    const drafts = await ctx.db.query("trips")
      .withIndex("by_status", (q) =>
        q.eq("status", "draft").lt("_creationTime", now - 2 * DRAFT_EXPIRY))
      .take(BATCH);
    for (const t of drafts) await fire({ tripId: t._id, event: "expireDraft", version: t.version });

    // Finished trips whose deletion was missed.
    const stale = await ctx.db.query("trips")
      .withIndex("by_purgedAt_and_endedAt", (q) =>
        q.eq("purgedAt", undefined).gt("endedAt", 0).lte("endedAt", now - KEEP_AFTER_END - MINUTE))
      .take(BATCH);
    for (const t of stale) await ctx.scheduler.runAfter(0, internal.retention.purge, { tripId: t._id });

    // Sound left behind when a phone dies mid-call.
    const oldSound = await ctx.db.query("sound")
      .withIndex("by_at", (q) => q.lte("at", now - KEEP_SOUND)).take(300);
    for (const row of oldSound) await ctx.db.delete("sound", row._id);

    // Records of ordinary replies hold a chat ID, so they go after a day too.
    const oldReplies = await ctx.db.query("outbox")
      .withIndex("by_tripId", (q) => q.eq("tripId", undefined).lt("_creationTime", now - KEEP_AFTER_END))
      .take(300);
    for (const row of oldReplies) await ctx.db.delete("outbox", row._id);

    // Update IDs are kept only to spot repeats. One that failed still holds its message.
    const oldUpdates = await ctx.db.query("updates")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", now - 2 * KEEP_AFTER_END))
      .take(300);
    for (const row of oldUpdates) await ctx.db.delete("updates", row._id);

    // Messages whose sender crashed, or whose retry never ran.
    const lost = await ctx.db.query("outbox")
      .withIndex("by_status_and_nextTryAt", (q) => q.eq("status", "sending").lte("nextTryAt", now))
      .take(BATCH);
    for (const row of lost) {
      await ctx.db.patch("outbox", row._id, { status: "pending", nextTryAt: now });
      await ctx.scheduler.runAfter(0, internal.outboxNode.send, { id: row._id });
    }
    const late = await ctx.db.query("outbox")
      .withIndex("by_status_and_nextTryAt", (q) =>
        q.eq("status", "pending").lte("nextTryAt", now - SECOND_LOOK))
      .take(BATCH);
    for (const row of late) await ctx.scheduler.runAfter(0, internal.outboxNode.send, { id: row._id });
    return null;
  },
});
