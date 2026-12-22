import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { markContactUnreachable } from "./contacts";
import * as messages from "./lib/messages";
import { deleteCall } from "./live";
import { enqueueMessage } from "./outbox";
import { activeContact, openTrip } from "./people";

const BATCH = 25;

const findUser = (ctx: QueryCtx, telegramUserId: string) =>
  ctx.db.query("users")
    .withIndex("by_telegramUserId", (q) => q.eq("telegramUserId", telegramUserId)).first();
const contactRows = (ctx: QueryCtx, telegramUserId: string) =>
  ctx.db.query("contacts")
    .withIndex("by_telegramUserId", (q) => q.eq("telegramUserId", telegramUserId)).take(200);

/** Everything HomeSafe holds about one person, in words. */
export async function privacySummary(ctx: QueryCtx, telegramUserId: string): Promise<messages.Message> {
  const user = await findUser(ctx, telegramUserId);
  const rows = await contactRows(ctx, telegramUserId);
  if (!user && !rows.length) return messages.privacyNothing();

  const owners: string[] = [];
  for (const row of rows) {
    if (row.status !== "active") continue;
    const owner = await ctx.db.get("users", row.ownerId);
    if (owner) owners.push(owner.name);
  }
  const trips = user
    ? await ctx.db.query("trips").withIndex("by_userId_and_status", (q) => q.eq("userId", user._id)).take(101)
    : [];
  return messages.privacy({
    name: user?.name ?? rows[0].name ?? "Not saved",
    timeZone: user?.zoneSetAt ? user.timeZone : undefined,
    contactName: user ? (await activeContact(ctx, user._id))?.name : undefined,
    contactFor: owners,
    trips: trips.length,
    withDetails: trips.filter((t) => t.from || t.to || t.vehicle || t.voiceFileId || t.lastLocation).length,
  });
}

/** Deletes a trip and everything attached to it. */
export async function eraseTrip(ctx: MutationCtx, tripId: Id<"trips">) {
  const events = await ctx.db.query("events")
    .withIndex("by_tripId_and_at", (q) => q.eq("tripId", tripId)).take(500);
  for (const row of events) await ctx.db.delete("events", row._id);
  const sent = await ctx.db.query("outbox")
    .withIndex("by_tripId", (q) => q.eq("tripId", tripId)).take(500);
  for (const row of sent) await ctx.db.delete("outbox", row._id);
  await deleteCall(ctx, tripId);
  await ctx.db.delete("trips", tripId);
}

/**
 * Deletes a person's data. Refused during a trip: a quiet delete would switch
 * off the check-in that someone may be relying on.
 */
export async function erasePerson(ctx: MutationCtx, telegramUserId: string): Promise<messages.Message> {
  const user = await findUser(ctx, telegramUserId);
  if (user && (await openTrip(ctx, user._id))) return messages.privacyTripOpen();

  // As someone's contact. The people relying on them are told first.
  await markContactUnreachable(ctx, telegramUserId, "stopped");
  for (const row of await contactRows(ctx, telegramUserId)) await ctx.db.delete("contacts", row._id);

  if (user) {
    const theirs = await ctx.db.query("contacts")
      .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", user._id)).take(200);
    for (const row of theirs) {
      if (row.status === "active" && row.chatId) {
        await enqueueMessage(
          ctx, { key: `contact:${row._id}:released`, chatId: row.chatId, kind: "update" },
          messages.contactReleased(user.name),
        );
      }
      await ctx.db.delete("contacts", row._id);
    }
    await ctx.db.delete("users", user._id);
    await eraseTrips(ctx, user._id);
  }
  return messages.privacyDeleted();
}

async function eraseTrips(ctx: MutationCtx, userId: Id<"users">) {
  const trips = await ctx.db.query("trips")
    .withIndex("by_userId_and_status", (q) => q.eq("userId", userId)).take(BATCH);
  for (const trip of trips) await eraseTrip(ctx, trip._id);
  if (trips.length === BATCH) await ctx.scheduler.runAfter(0, internal.privacy.eraseMore, { userId });
}

export const eraseMore = internalMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    await eraseTrips(ctx, userId);
    return null;
  },
});
