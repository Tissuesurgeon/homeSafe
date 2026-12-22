import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { DAY } from "./config";
import * as messages from "./lib/messages";
import { missingTime } from "./lib/messages";
import { cleanZone } from "./lib/time";
import { randomToken } from "./lib/token";
import { enqueueMessage } from "./outbox";
import { activeContact, currentDraft, openTrip } from "./people";

/**
 * Telegram never says what time it is for someone, so each traveller confirms
 * their zone once. A wrong guess would mean a check-in at the wrong hour.
 */
export async function askZone(ctx: MutationCtx, user: Doc<"users">): Promise<messages.Message> {
  return messages.askZone(await zoneToken(ctx, user));
}

/** The token for the page's secret link. A working one is reused, so older buttons still open. */
export async function zoneToken(ctx: MutationCtx, user: Doc<"users">): Promise<string> {
  if (user.zoneToken && (user.zoneTokenExpiresAt ?? 0) > Date.now()) return user.zoneToken;
  const token = randomToken();
  await ctx.db.patch("users", user._id, { zoneToken: token, zoneTokenExpiresAt: Date.now() + DAY });
  return token;
}

/** Saves the zone and says what happens next. A running trip keeps its times. */
export async function saveZone(ctx: MutationCtx, user: Doc<"users">, timeZone: string) {
  const now = Date.now();
  await ctx.db.patch("users", user._id, {
    timeZone, zoneSetAt: now, zoneToken: undefined, zoneTokenExpiresAt: undefined,
  });
  const say = (step: string, message: messages.Message) =>
    enqueueMessage(ctx, { key: `zone:${user._id}:${now}:${step}`, chatId: user.chatId, kind: "reply" }, message);

  const trip = await openTrip(ctx, user._id);
  const contact = await activeContact(ctx, user._id);
  const draft = trip ? null : await currentDraft(ctx, user._id);
  await say("set", messages.zoneSet(timeZone, now, trip ? "running" : !contact ? "noContact" : draft ? "draft" : "ready"));
  if (!draft) return;
  // "By 9" was worked out on the old clock, so ask for the time again.
  await ctx.db.patch("trips", draft._id, { dueAt: undefined, version: draft.version + 1 });
  if (contact) await say("time", missingTime(draft));
}

const byToken = (ctx: QueryCtx, token: string) =>
  token.length === 32
    ? ctx.db.query("users").withIndex("by_zoneToken", (q) => q.eq("zoneToken", token)).unique()
    : null;

export const get = query({
  args: { token: v.string() },
  returns: v.union(v.null(), v.object({ expiresAt: v.number(), current: v.optional(v.string()) })),
  handler: async (ctx, { token }) => {
    const user = await byToken(ctx, token);
    return user && {
      expiresAt: user.zoneTokenExpiresAt ?? 0,
      current: user.zoneSetAt ? user.timeZone : undefined,
    };
  },
});

/** Works once. Returns false if the link or the zone is no good. */
export const set = mutation({
  args: { token: v.string(), timeZone: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { token, timeZone }) => {
    const user = await byToken(ctx, token);
    const zone = cleanZone(timeZone);
    if (!user || !zone || (user.zoneTokenExpiresAt ?? 0) <= Date.now()) return false;
    await saveZone(ctx, user, zone);
    return true;
  },
});
