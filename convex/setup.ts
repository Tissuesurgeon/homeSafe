import { v } from "convex/values";
import { internalAction, internalMutation } from "./_generated/server";
import { findZone, formatTime, parseArrival, zoneName } from "./lib/time";
import { randomToken } from "./lib/token";
import { callTelegram, uploadBotPhoto } from "./lib/telegramApi";

/** Run once per deployment: npx convex run setup:registerWebhook */
export const registerWebhook = internalAction({
  args: {},
  returns: v.string(),
  handler: async () => {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!secret) throw new Error("TELEGRAM_WEBHOOK_SECRET is not set");
    // Drop any path: CONVEX_SITE_URL may already include the "/api" prefix.
    const url = `${new URL(process.env.CONVEX_SITE_URL!).origin}/api/telegram`;
    await callTelegram("setWebhook", {
      url,
      secret_token: secret,
      allowed_updates: ["message", "edited_message", "callback_query", "my_chat_member"],
    });
    return url;
  },
});

/**
 * Sets the bot's profile: name, descriptions, command menu and photo.
 * npx convex run setup:dressBot '{"site":"https://..."}'
 */
export const dressBot = internalAction({
  args: { site: v.optional(v.string()) },
  returns: v.string(),
  handler: async (_ctx, { site }) => {
    await callTelegram("setMyName", { name: "HomeSafe" });
    await callTelegram("setMyShortDescription", {
      short_description: "Text me when you get home. And if you don't, I'll tell someone you trust.",
    });
    await callTelegram("setMyDescription", {
      description: "\"Text me when you get home.\"\n\nTell me where you're going and when you'll be back. I'll check that you got there. If you don't answer, I alert the person you chose.\n\nNot an emergency service. In an emergency, call your local emergency number.",
    });
    await callTelegram("setMyCommands", {
      commands: [
        { command: "trip", description: "Start a trip" },
        { command: "safe", description: "Say you're home" },
        { command: "cancel", description: "Cancel your trip" },
        { command: "contact", description: "Add or change your trusted contact" },
        { command: "timezone", description: "Set your time zone" },
        { command: "stop", description: "Stop being someone's contact" },
        { command: "privacy", description: "See or delete what I keep about you" },
      ],
    });
    await callTelegram("setChatMenuButton", { menu_button: { type: "commands" } });
    if (!site) return "Done, without a photo";
    const photo = await fetch(`${site}/cards/bot.jpg`);
    if (!photo.ok || !photo.headers.get("content-type")?.startsWith("image/")) {
      throw new Error("The bot photo isn't on that site");
    }
    await uploadBotPhoto(await photo.blob());
    return "Done, with a photo";
  },
});

/** Shows which bot the token belongs to and the state of its webhook. */
export const checkBot = internalAction({
  args: {},
  returns: v.any(),
  handler: async () => {
    const me = await callTelegram<{ username: string }>("getMe");
    const hook = await callTelegram<Record<string, unknown>>("getWebhookInfo");
    return {
      username: me.username,
      url: hook.url,
      pending: hook.pending_update_count,
      lastError: hook.last_error_message ?? null,
      allowed: hook.allowed_updates ?? null,
    };
  },
});

/** Proves time zones and secure tokens work in this deployment's runtime. */
export const selfCheck = internalMutation({
  args: {},
  returns: v.any(),
  handler: async () => {
    const now = Date.parse("2026-12-22T20:00:00Z");
    return {
      zones: ["New York", "london", "Kolkata", "Auckland", "Accra", "Nowhere"].map((place) => {
        const zone = findZone(place);
        return zone ? [zone, zoneName(zone), formatTime(now, zone), new Date(parseArrival("home by 9", now, zone)!).toISOString()] : null;
      }),
      tokensDiffer: randomToken() !== randomToken(),
      tokenLength: randomToken().length,
    };
  },
});
