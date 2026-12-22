import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

export type ReachableContact = Doc<"contacts"> & { chatId: string; name: string };

export async function loadPeople(
  ctx: QueryCtx, trip: Pick<Doc<"trips">, "userId" | "contactId">,
) {
  const user = trip.userId ? await ctx.db.get("users", trip.userId) : null;
  const contact = trip.contactId ? await ctx.db.get("contacts", trip.contactId) : null;
  return {
    user,
    contact: contact?.chatId && contact.name ? (contact as ReachableContact) : null,
  };
}

export async function activeContact(ctx: QueryCtx, ownerId: Id<"users">) {
  const contact = await ctx.db
    .query("contacts")
    .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", ownerId).eq("status", "active"))
    .first();
  return contact?.chatId && contact.name ? (contact as ReachableContact) : null;
}

/** The traveller's one unfinished trip, if any. Drafts are not counted. */
export async function openTrip(ctx: QueryCtx, userId: Id<"users">) {
  for (const status of ["alerted", "checking", "active"] as const) {
    const trip = await ctx.db
      .query("trips")
      .withIndex("by_userId_and_status", (q) => q.eq("userId", userId).eq("status", status))
      .first();
    if (trip) return trip;
  }
  return null;
}

export async function currentDraft(ctx: QueryCtx, userId: Id<"users">) {
  return await ctx.db
    .query("trips")
    .withIndex("by_userId_and_status", (q) => q.eq("userId", userId).eq("status", "draft"))
    .first();
}
