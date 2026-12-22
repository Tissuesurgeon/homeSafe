import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { INVITE_EXPIRY } from "./config";
import * as messages from "./lib/messages";
import { randomToken } from "./lib/token";
import { enqueueMessage } from "./outbox";
import { openTrip } from "./people";
import { zoneToken } from "./zone";

type Reply = (message: messages.Message) => Promise<void>;
type Sender = { telegramUserId: string; chatId: string; name: string };

export async function createInvite(ctx: MutationCtx, user: Doc<"users">, reply: Reply) {
  const botUsername = process.env.TELEGRAM_BOT_USERNAME;
  if (!botUsername) throw new Error("TELEGRAM_BOT_USERNAME is not set");
  // A new invite replaces any that nobody accepted.
  const old = await ctx.db.query("contacts")
    .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", user._id).eq("status", "invited"))
    .take(50);
  for (const row of old) await ctx.db.delete("contacts", row._id);
  const token = randomToken();
  await ctx.db.insert("contacts", {
    ownerId: user._id, status: "invited", inviteToken: token,
    inviteExpiresAt: Date.now() + INVITE_EXPIRY,
  });
  await reply(messages.inviteLink(botUsername, token));
}

const usable = (contact: Doc<"contacts">) =>
  contact.status === "invited" && (contact.inviteExpiresAt ?? 0) > Date.now();

/** Someone opened an invite link. The first person to open it owns it. */
export async function openInvite(ctx: MutationCtx, token: string, sender: Sender, reply: Reply) {
  const contact = await ctx.db.query("contacts")
    .withIndex("by_inviteToken", (q) => q.eq("inviteToken", token)).unique();
  if (!contact || !usable(contact)) return await reply(messages.inviteInvalid());
  const owner = await ctx.db.get("users", contact.ownerId);
  if (!owner) return await reply(messages.inviteInvalid());
  if (owner.telegramUserId === sender.telegramUserId) return await reply(messages.inviteSelf());
  if (contact.telegramUserId && contact.telegramUserId !== sender.telegramUserId) {
    return await reply(messages.inviteInvalid());
  }
  await ctx.db.patch("contacts", contact._id, { ...sender });
  await reply(messages.contactInvite(owner.name, contact._id));
}

export async function answerInvite(
  ctx: MutationCtx, contactId: Id<"contacts">, agreed: boolean, sender: Sender, reply: Reply,
) {
  const contact = await ctx.db.get("contacts", contactId);
  // Only the person who opened the link may answer it.
  if (contact && contact.telegramUserId !== sender.telegramUserId) return;
  if (!contact || !usable(contact)) {
    if (contact?.status !== "active") await reply(messages.inviteInvalid());
    return;
  }
  const owner = await ctx.db.get("users", contact.ownerId);
  if (!owner) return;
  const tellOwner = (label: string, message: messages.Message) =>
    enqueueMessage(ctx, { key: `contact:${contactId}:${label}`, chatId: owner.chatId, kind: "update" }, message);

  if (!agreed) {
    await ctx.db.delete("contacts", contactId);
    await reply(messages.contactDeclined());
    return await tellOwner("declined", messages.ownerContactDeclined());
  }

  const previous = await ctx.db.query("contacts")
    .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", owner._id).eq("status", "active"))
    .take(10);
  for (const row of previous) await ctx.db.patch("contacts", row._id, { status: "stopped" });
  await ctx.db.patch("contacts", contactId, {
    ...sender, status: "active", inviteToken: undefined, inviteExpiresAt: undefined,
  });
  // A trip that hasn't raised an alert yet should alert the new person.
  const trip = await openTrip(ctx, owner._id);
  if (trip && trip.status !== "alerted") await ctx.db.patch("trips", trip._id, { contactId });
  await reply(messages.contactAgreed(owner.name));
  await tellOwner("agreed", messages.ownerContactAgreed(sender.name, owner.zoneSetAt ? undefined : await zoneToken(ctx, owner)));
}

/** The contact blocked the bot or sent /stop. Tell everyone relying on them. */
export async function markContactUnreachable(
  ctx: MutationCtx, telegramUserId: string, status: "blocked" | "stopped",
): Promise<number> {
  const rows = await ctx.db.query("contacts")
    .withIndex("by_telegramUserId", (q) => q.eq("telegramUserId", telegramUserId)).take(200);
  let count = 0;
  for (const row of rows) {
    if (row.status !== "active") continue;
    count++;
    await ctx.db.patch("contacts", row._id, { status });
    const owner = await ctx.db.get("users", row.ownerId);
    if (!owner) continue;
    const trip = await openTrip(ctx, owner._id);
    await enqueueMessage(
      ctx,
      { key: `contact:${row._id}:lost:${Date.now()}`, chatId: owner.chatId, kind: "update" },
      messages.ownerContactLost(row.name ?? "Your contact", trip?.contactId === row._id),
    );
  }
  return count;
}

/** The contact unblocked the bot, so alerts can reach them again. */
export async function markContactUnblocked(ctx: MutationCtx, telegramUserId: string) {
  const rows = await ctx.db.query("contacts")
    .withIndex("by_telegramUserId", (q) => q.eq("telegramUserId", telegramUserId)).take(200);
  for (const row of rows) {
    if (row.status !== "blocked") continue;
    const other = await ctx.db.query("contacts")
      .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", row.ownerId).eq("status", "active"))
      .first();
    await ctx.db.patch("contacts", row._id, { status: other ? "stopped" : "active" });
  }
}
