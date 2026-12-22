import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { DEFAULT_TIME_ZONE, MAX_VOICE_SECONDS, MINUTE } from "./config";
import { answerInvite, createInvite, markContactUnblocked, markContactUnreachable, openInvite } from "./contacts";
import { draftMessage, saveDraft, startVoice } from "./drafts";
import { callFor } from "./live";
import * as messages from "./lib/messages";
import { parseTrip } from "./lib/parseTrip";
import { findZone } from "./lib/time";
import { saveLocation } from "./location";
import { enqueueMessage } from "./outbox";
import { activeContact, currentDraft, loadPeople, openTrip } from "./people";
import { erasePerson, privacySummary } from "./privacy";
import { askZone, saveZone, zoneToken } from "./zone";
import { applyEvent, type TripEvent } from "./trips";

// Only the parts of Telegram's update that HomeSafe reads.
type TgUser = { id: number; first_name?: string; is_bot?: boolean };
type TgMessage = {
  message_id: number; date: number; edit_date?: number; from?: TgUser;
  chat: { id: number; type: string }; text?: string;
  voice?: { file_id: string; duration: number };
  location?: { latitude: number; longitude: number };
};
type TgUpdate = {
  update_id: number; message?: TgMessage; edited_message?: TgMessage;
  callback_query?: { id: string; from: TgUser; data?: string; message?: { message_id: number; chat: { id: number; type: string } } };
  my_chat_member?: { chat: { id: number; type: string }; new_chat_member: { status: string } };
};
type Reply = (message: messages.Message) => Promise<void>;

/**
 * Saves the update and schedules the work together. Repeats do nothing.
 * Only the row ID is scheduled: Convex keeps scheduled arguments for days, and
 * an update can hold names, messages and locations.
 */
export const receive = internalMutation({
  args: { updateId: v.number(), update: v.any() },
  returns: v.boolean(),
  handler: async (ctx, { updateId, update }) => {
    const seen = await ctx.db.query("updates")
      .withIndex("by_updateId", (q) => q.eq("updateId", updateId)).first();
    if (seen) return false;
    const id = await ctx.db.insert("updates", { updateId, receivedAt: Date.now(), payload: update });
    await ctx.scheduler.runAfter(0, internal.updates.handle, { id });
    return true;
  },
});

export const handle = internalMutation({
  args: { id: v.id("updates") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get("updates", id);
    if (!row?.payload) return null;
    await ctx.db.patch("updates", id, { payload: undefined });
    await route(ctx, row.payload as TgUpdate);
    return null;
  },
});

async function route(ctx: MutationCtx, update: TgUpdate) {
  let sent = 0;
  const replyTo = (chatId: string): Reply => (message) =>
    enqueueMessage(ctx, { key: `reply:${update.update_id}:${sent++}`, chatId, kind: "reply" }, message);

  if (update.my_chat_member?.chat.type === "private") {
    const person = String(update.my_chat_member.chat.id);
    if (update.my_chat_member.new_chat_member.status === "kicked") {
      await markContactUnreachable(ctx, person, "blocked");
    } else {
      await markContactUnblocked(ctx, person);
    }
    return;
  }

  if (update.callback_query) return await handleTap(ctx, update.callback_query, replyTo);

  const message = update.message ?? update.edited_message;
  if (!message?.from || message.from.is_bot || message.chat.type !== "private") return;
  const reply = replyTo(String(message.chat.id));
  const sender = senderOf(message.from, message.chat.id);

  if (message.location) {
    const user = await findUser(ctx, sender.telegramUserId);
    const trip = user && (await openTrip(ctx, user._id));
    if (trip) {
      await saveLocation(ctx, trip, {
        lat: message.location.latitude, lng: message.location.longitude,
        at: (message.edit_date ?? message.date) * 1000,
      });
    } else if (update.message) {
      await reply(messages.noTrip());
    }
    return;
  }
  // Editing an old text message doesn't change a trip.
  if (!update.message) return;
  await handleMessage(ctx, message, sender, reply);
}

const senderOf = (from: TgUser, chatId: number) => ({
  telegramUserId: String(from.id),
  chatId: String(chatId),
  name: (from.first_name ?? "").replace(/\s+/g, " ").trim().slice(0, 64) || "Someone",
});

const findUser = (ctx: MutationCtx, telegramUserId: string) =>
  ctx.db.query("users")
    .withIndex("by_telegramUserId", (q) => q.eq("telegramUserId", telegramUserId)).first();

async function saveUser(ctx: MutationCtx, sender: ReturnType<typeof senderOf>): Promise<Doc<"users">> {
  const existing = await findUser(ctx, sender.telegramUserId);
  if (existing) {
    if (existing.name !== sender.name || existing.chatId !== sender.chatId) {
      await ctx.db.patch("users", existing._id, sender);
    }
    return { ...existing, ...sender };
  }
  const id = await ctx.db.insert("users", { ...sender, timeZone: DEFAULT_TIME_ZONE });
  return (await ctx.db.get("users", id))!;
}

// Whole messages only, so "I'm not safe" can never count as safe.
const SAFE = /^(?:yes[,.]?\s+)?(?:i'?m\s+|i am\s+)?(?:home\s+(?:and\s+)?)?(?:safe|home)(?:\s+now)?[\s.!]*$/i;

async function handleMessage(
  ctx: MutationCtx, message: TgMessage, sender: ReturnType<typeof senderOf>, reply: Reply,
) {
  const text = message.text?.trim() ?? "";
  const [, command, argument] = /^\/(\w+)(?:@\w+)?(?:\s+(\S+))?/.exec(text) ?? [];

  if (command === "start" && argument?.startsWith("c_")) {
    return await openInvite(ctx, argument.slice(2), sender, reply);
  }
  if (command === "stop") {
    return await reply(messages.stoppedAsContact(
      await markContactUnreachable(ctx, sender.telegramUserId, "stopped"),
    ));
  }

  // Before saveUser, so that asking doesn't create a record.
  if (command === "privacy") return await reply(await privacySummary(ctx, sender.telegramUserId));

  const user = await saveUser(ctx, sender);
  const contact = await activeContact(ctx, user._id);
  const trip = await openTrip(ctx, user._id);

  if (command === "safe" || SAFE.test(text.replace(/[’‘]/g, "'"))) {
    if (!trip) return await reply(messages.noTrip());
    await applyEvent(ctx, trip._id, { type: "safe" });
    return;
  }
  if (command === "cancel") {
    const target = trip ?? (await currentDraft(ctx, user._id));
    if (!target) return await reply(messages.noTrip());
    if (target.status === "alerted") return await reply(messages.cannotCancelAlert(target, (await callFor(ctx, target._id))?.micToken));
    await applyEvent(ctx, target._id, { type: "cancel" });
    return;
  }
  if (command === "contact") {
    return contact
      ? await reply(messages.contactStatusMessage(contact.name))
      : await createInvite(ctx, user, reply);
  }
  if (command === "timezone") {
    const place = text.replace(/^\S+\s*/, "");
    const zone = place && findZone(place);
    if (zone) return await saveZone(ctx, user, zone);
    const token = await zoneToken(ctx, user);
    return await reply(place ? messages.zoneUnknown(token)
      : user.zoneSetAt ? messages.zoneStatus(user.timeZone, Date.now(), token) : messages.askZone(token));
  }
  if (command && command !== "start" && command !== "trip") return await reply(messages.help());

  if (trip) {
    return await reply(trip.status === "alerted"
      ? messages.cannotCancelAlert(trip, (await callFor(ctx, trip._id))?.micToken)
      : messages.tripAlreadyOpen(trip, user.timeZone));
  }
  if (!contact) return await reply(messages.welcome());
  if (!user.zoneSetAt) return await reply(await askZone(ctx, user));
  if (command) return await reply(messages.newTrip());
  if (message.voice) {
    if (message.voice.duration > MAX_VOICE_SECONDS) return await reply(messages.voiceTooLong());
    await reply(messages.voiceListening());
    return await startVoice(ctx, user._id, {
      fileId: message.voice.file_id, sentAt: message.date * 1000,
    });
  }

  const details = parseTrip(text, message.date * 1000, user.timeZone);
  if (!details.from && !details.to && !details.vehicle && !details.dueAt) {
    return await reply(messages.newTrip());
  }
  await reply(draftMessage(await saveDraft(ctx, user._id, details), user, contact.name));
}

const TRAVELLER_ACTIONS: Record<string, TripEvent["type"]> = {
  start: "start", cancel: "cancel", safe: "safe", more: "extend", help: "help",
};
const CONTACT_ACTIONS: Record<string, "acknowledge" | "reached"> = {
  ack: "acknowledge", reached: "reached",
};
const PRESET_MINUTES: Record<string, number> = { in30: 30, in60: 60, in120: 120 };

async function handleTap(
  ctx: MutationCtx, tap: NonNullable<TgUpdate["callback_query"]>, replyTo: (chatId: string) => Reply,
) {
  const finish = (text?: string, clear = true) =>
    ctx.scheduler.runAfter(0, internal.telegramCalls.finishTap, {
      callbackQueryId: tap.id, text,
      clear: clear && tap.message
        ? { chatId: String(tap.message.chat.id), messageId: tap.message.message_id }
        : undefined,
    });
  if (!tap.message || tap.message.chat.type !== "private") return void (await finish(undefined, false));

  const sender = senderOf(tap.from, tap.message.chat.id);
  const reply = replyTo(sender.chatId);
  const [area, action, rawId] = (tap.data ?? "").split(":");

  if (area === "c") {
    if (action === "choose") {
      await createInvite(ctx, await saveUser(ctx, sender), reply);
    } else {
      const contactId = ctx.db.normalizeId("contacts", rawId ?? "");
      if (contactId) await answerInvite(ctx, contactId, action === "yes", sender, reply);
      else await reply(messages.inviteInvalid());
    }
    return void (await finish());
  }

  if (area === "p") {
    if (action === "ask") await reply(messages.privacyConfirm());
    else if (action === "yes") await reply(await erasePerson(ctx, sender.telegramUserId));
    return void (await finish(action === "keep" ? "Nothing was deleted." : undefined));
  }

  const tripId = area === "t" ? ctx.db.normalizeId("trips", rawId ?? "") : null;
  const trip = tripId && (await ctx.db.get("trips", tripId));
  if (!trip) return void (await finish("That trip is no longer here."));

  // Who tapped decides what they may do. The button data proves nothing.
  const { user, contact } = await loadPeople(ctx, trip);
  const isTraveller = user?.telegramUserId === sender.telegramUserId;
  const isContact = contact?.telegramUserId === sender.telegramUserId;
  const allowed = action in CONTACT_ACTIONS ? isContact : isTraveller;
  if (!allowed || !user) return void (await finish("That button isn't for you.", false));

  if (action in CONTACT_ACTIONS) {
    await applyEvent(ctx, trip._id, { type: CONTACT_ACTIONS[action] });
    return void (await finish());
  }

  // A draft from before they were asked. Its time may be on the wrong clock.
  if (!user.zoneSetAt && trip.status === "draft" && action !== "cancel") {
    await reply(await askZone(ctx, user));
    return void (await finish());
  }

  if (action in PRESET_MINUTES || action === "change") {
    if (trip.status !== "draft") return void (await finish("That trip has already moved on."));
    if (action === "change") {
      await reply(messages.newTrip());
    } else {
      const active = await activeContact(ctx, user._id);
      const draft = await saveDraft(ctx, user._id, { dueAt: Date.now() + PRESET_MINUTES[action] * MINUTE });
      if (active) await reply(draftMessage(draft, user, active.name));
      else await reply(messages.welcome());
    }
    return void (await finish());
  }

  const type = TRAVELLER_ACTIONS[action];
  if (!type) return void (await finish());
  if (type === "start" && (await openTrip(ctx, user._id))) {
    return void (await finish("You already have a trip running."));
  }
  const outcome = await applyEvent(
    ctx, trip._id,
    type === "extend" ? { type, messageId: tap.message.message_id } : ({ type } as TripEvent),
  );
  if (outcome === "timePassed") await reply(messages.missingTime(trip, true));
  if (outcome === "noContact") await reply(messages.welcome());
  await finish();
}
