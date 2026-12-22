import { convexTest } from "convex-test";
import { vi } from "vitest";
import { internal } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");

export const START = Date.parse("2026-12-22T20:00:00Z");
export const MIN = 60_000;
export const TRAVELLER = { id: 100, first_name: "Ama" };
export const CONTACT = { id: 200, first_name: "Kofi" };
export const STRANGER = { id: 300, first_name: "Yaw" };
type Person = typeof TRAVELLER;

export type Sent = { chatId: string; method: string; text: string; buttons: Record<string, string>; html: boolean };

/** What the fake Telegram received, and how it should respond. */
export const telegram = {
  sent: [] as Sent[],
  fail: null as null | ((m: Sent) => unknown),
};

/** What a person reads: paragraphs on one line, without tags. */
const readable = (html: string) =>
  html.replace(/<a href="([^"]+)">[^<]*<\/a>/g, "$1").replace(/<[^>]+>/g, "").replace(/\n+/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export const fakeSend = async (
  chatId: string, message: { method: string; params: Record<string, any> },
) => {
  const buttons: Record<string, string> = {};
  for (const b of message.params.reply_markup?.inline_keyboard?.flat() ?? []) {
    buttons[b.text] = b.callback_data ?? b.web_app?.url ?? b.url;
  }
  const sent = { chatId, method: message.method, text: readable(message.params.text ?? message.params.caption ?? ""), buttons, html: Boolean(message.params.parse_mode) };
  const error = telegram.fail?.(sent);
  if (error) throw error;
  telegram.sent.push(sent);
  return { messageId: String(telegram.sent.length) };
};

export const telegramError = (errorCode: number, message: string, retry_after?: number) =>
  Object.assign(new Error(message), {
    name: "TelegramApiError", errorCode, parameters: retry_after ? { retry_after } : undefined,
  });

export function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true, result: true }))));
  process.env.TELEGRAM_BOT_TOKEN = "1:test";
  process.env.TELEGRAM_BOT_USERNAME = "test_bot";
  process.env.TELEGRAM_WEBHOOK_SECRET = "right-secret";
  telegram.sent = [];
  telegram.fail = null;

  const t = convexTest({ schema, modules });
  let updateId = 1;
  let messageId = 1000;

  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      vi.advanceTimersByTime(1);
      await t.finishInProgressScheduledFunctions();
    }
  };
  const advance = async (ms: number) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      vi.advanceTimersByTime(Math.min(5_000, end - Date.now()));
      await t.finishInProgressScheduledFunctions();
    }
    await settle();
  };
  const receive = (update: Record<string, unknown>) =>
    t.mutation(internal.updates.receive, { updateId: update.update_id as number, update });
  const deliver = async (body: Record<string, unknown>) => {
    const update = { update_id: updateId++, ...body };
    await receive(update);
    await settle();
    return update;
  };
  const chat = (p: Person) => ({ id: p.id, type: "private" });
  const say = (from: Person, text: string, extra = {}) =>
    deliver({ message: { message_id: messageId++, date: Math.floor(Date.now() / 1000), from, chat: chat(from), text, ...extra } });
  const tapUpdate = (from: Person, data: string, onMessage = messageId++) => ({
    callback_query: { id: `q${updateId}`, from, data, message: { message_id: onMessage, chat: chat(from) } },
  });
  const tap = (from: Person, data: string, onMessage?: number) => deliver(tapUpdate(from, data, onMessage));
  const to = (p: Person) => telegram.sent.filter((m) => m.chatId === String(p.id));
  const last = (p: Person) => to(p).at(-1)!;
  /** Taps a button on the newest message that has it. */
  const press = (p: Person, label: string) => {
    const m = to(p).findLast((x) => label in x.buttons);
    if (!m) throw new Error(`No "${label}" button for ${p.first_name}`);
    return tap(p, m.buttons[label]);
  };
  const trip = (): Promise<Doc<"trips">> =>
    t.run(async (ctx) => (await ctx.db.query("trips").order("desc").first())!);
  const invite = async () => {
    await say(TRAVELLER, "/start");
    await press(TRAVELLER, "Choose my person");
    return /c_[0-9a-f]+/.exec(last(TRAVELLER).text)![0];
  };
  const addContact = async () => {
    const token = await invite();
    await say(CONTACT, `/start ${token}`);
    await press(CONTACT, "I agree");
    await say(TRAVELLER, "/timezone Accra");
  };
  const startTrip = async (text = "Leaving Osu in a blue Corolla, going to Madina, home by 9.") => {
    await say(TRAVELLER, text);
    await press(TRAVELLER, "Start trip");
  };
  return {
    t, settle, advance, receive, deliver, say, tap, tapUpdate, press, to, last, trip, invite, addContact, startTrip,
    sweep: async () => { await t.mutation(internal.timers.sweep, {}); await settle(); },
    /** Jumps ahead and loses every pending timer. Clearing also resets the clock. */
    skipTimers: (ms: number) => {
      const then = Date.now() + ms;
      vi.clearAllTimers();
      vi.setSystemTime(then);
    },
  };
}
