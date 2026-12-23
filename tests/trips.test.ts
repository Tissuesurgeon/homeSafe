import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../convex/_generated/api";
import { CONTACT, MIN, setup, START, STRANGER, telegram, telegramError, TRAVELLER } from "./helpers";

vi.mock("../convex/lib/sendTelegram", async () => ({
  sendTelegram: (await import("./helpers")).fakeSend,
}));

let h: ReturnType<typeof setup>;
beforeEach(() => { h = setup(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const count = (p: typeof CONTACT, text: RegExp) => h.to(p).filter((m) => text.test(m.text)).length;
const ALERT = /hasn't checked in/;

describe("the main journey", () => {
  beforeEach(() => h.addContact());

  test("ignored trip alerts the contact, then 'I'm safe' sends the all-clear", async () => {
    await h.say(TRAVELLER, "Leaving Osu in a blue Corolla, going to Madina, home by 9.");
    expect(h.last(TRAVELLER).text).toBe(
      "Have I got this right? Trip: Osu to Madina In: blue Corolla I check on you: at 9:00 pm, Accra time No answer? I alert Kofi: at 9:10 pm When you start, I'll tell Kofi about this trip.",
    );
    await h.press(TRAVELLER, "Start trip");
    expect(h.last(TRAVELLER).text).toMatch(/^Safe travels. I'll check on you at 9:00 pm, Accra time/);
    expect(h.last(CONTACT).text).toContain("Ama has started a trip. Ama should be home by 9:00 pm, Accra time.");
    expect(h.last(CONTACT).text).toContain("Trip: Osu to Madina In: blue Corolla");

    await h.advance(60 * MIN);
    expect(h.last(TRAVELLER).text).toBe("Home safe?");
    await h.advance(5 * MIN);
    expect(h.last(TRAVELLER).text).toBe("Still waiting for you. I'll alert Kofi in 5 minutes.");
    expect(count(CONTACT, ALERT)).toBe(0);

    await h.advance(5 * MIN);
    expect((await h.trip()).status).toBe("alerted");
    expect(h.last(CONTACT).text).toContain("Ama hasn't checked in. Please call them now. They expected to be home by 9:00 pm, Accra time.");
    expect(h.last(CONTACT).text).toContain("Trip: Osu to Madina In: blue Corolla");
    expect(h.last(TRAVELLER).text).toBe("I've alerted Kofi. Tap below when you're safe.");

    await h.press(CONTACT, "I'm on it");
    expect(h.last(TRAVELLER).text).toBe("Kofi has seen the alert and is on it.");

    await h.press(TRAVELLER, "I'm safe");
    expect((await h.trip()).status).toBe("safe");
    expect(h.last(CONTACT).text).toBe("Ama is safe. Thank you for looking out for them.");
    await h.advance(30 * MIN);
    expect(count(CONTACT, ALERT)).toBe(1);
  });

  test("on a normal trip the contact hears that it started and that it ended, and no more", async () => {
    const before = h.to(CONTACT).length;
    await h.startTrip();
    await h.say(TRAVELLER, "I’m safe!");
    await h.advance(120 * MIN);
    expect((await h.trip()).status).toBe("safe");
    const heard = h.to(CONTACT).slice(before);
    expect(heard.map((m) => m.text.split(".")[0])).toEqual(["Ama has started a trip", "Ama is home safe"]);
    expect(heard.flatMap((m) => Object.keys(m.buttons))).toEqual([]);
    expect(h.last(TRAVELLER).text).toBe("Welcome home. Glad you're safe. I'm telling Kofi that you're home.");
  });

  test("the contact hears about a new time and a cancelled trip, but never about a draft", async () => {
    const before = h.to(CONTACT).length;
    await h.say(TRAVELLER, "going to Madina, home by 9");
    await h.press(TRAVELLER, "Cancel");
    expect(h.to(CONTACT)).toHaveLength(before);
    await h.startTrip();
    await h.press(TRAVELLER, "15 more minutes");
    expect(h.last(CONTACT).text).toContain("Ama needs more time. Ama should now be home by 9:15 pm, Accra time.");
    await h.say(TRAVELLER, "/cancel");
    expect(h.last(CONTACT).text).toBe("Ama cancelled the trip. I'm no longer checking on Ama.");
    expect(h.last(TRAVELLER).text).toBe("Trip cancelled. I won't check on you. I'm telling Kofi.");
  });

  test("late news about a trip never arrives after the alert or the ending", async () => {
    telegram.fail = (m) => (/has started a trip/.test(m.text) ? telegramError(500, "down") : null);
    await h.startTrip();
    await h.say(TRAVELLER, "I'm safe");
    telegram.fail = null;
    await h.advance(30 * MIN);
    expect(count(CONTACT, /has started a trip/)).toBe(0);
    expect(count(CONTACT, /is home safe/)).toBe(1);
  });

  test("a contact who left during the trip isn't told anything more", async () => {
    await h.startTrip();
    await h.say(CONTACT, "/stop");
    const before = h.to(CONTACT).length;
    await h.say(TRAVELLER, "I'm safe");
    expect(h.to(CONTACT)).toHaveLength(before);
    expect(h.last(TRAVELLER).text).toBe("Welcome home. Glad you're safe.");
  });

  test("'not safe' never counts as safe", async () => {
    await h.startTrip();
    await h.say(TRAVELLER, "I'm not safe");
    expect((await h.trip()).status).toBe("active");
  });

  test("an old timer does nothing after an extension", async () => {
    await h.startTrip();
    await h.advance(58 * MIN);
    await h.press(TRAVELLER, "15 more minutes");
    expect((await h.trip()).dueAt).toBe(START + 75 * MIN);
    await h.advance(16 * MIN); // past the old 9:00 and its whole grace period
    expect((await h.trip()).status).toBe("active");
    await h.advance(2 * MIN);
    expect((await h.trip()).status).toBe("checking");
  });

  test("extending while being checked on starts from now", async () => {
    await h.startTrip();
    await h.advance(66 * MIN);
    await h.press(TRAVELLER, "15 more minutes");
    const trip = await h.trip();
    expect(trip.status).toBe("active");
    expect(trip.dueAt! - Date.now()).toBeGreaterThan(14.9 * MIN);
    await h.advance(10 * MIN);
    expect(count(CONTACT, ALERT)).toBe(0);
  });

  test("a double tap acts once", async () => {
    await h.startTrip();
    const { _id } = await h.trip();
    await h.tap(TRAVELLER, `t:more:${_id}`, 555);
    await h.tap(TRAVELLER, `t:more:${_id}`, 555);
    expect(await h.trip()).toMatchObject({ extensions: 1, dueAt: START + 75 * MIN });
    await h.tap(TRAVELLER, `t:help:${_id}`, 556);
    await h.tap(TRAVELLER, `t:help:${_id}`, 556);
    expect(count(CONTACT, /asked for help/)).toBe(1);
  });

  test("the same Telegram update twice acts once", async () => {
    await h.startTrip();
    const { _id } = await h.trip();
    const update = await h.deliver(h.tapUpdate(TRAVELLER, `t:more:${_id}`));
    expect(await h.receive(update)).toBe(false);
    await h.settle();
    expect((await h.trip()).extensions).toBe(1);
  });

  test.each(["safe first", "alert first"])("safe and grace end together, %s", async (order) => {
    await h.startTrip();
    await h.advance(60 * MIN);
    const trip = await h.trip();
    const safe = () => h.deliver(h.tapUpdate(TRAVELLER, `t:safe:${trip._id}`));
    const end = () => h.t.mutation(internal.timers.fire, { tripId: trip._id, event: "graceEnd", version: trip.version });
    if (order === "safe first") { await safe(); expect(await end()).toBe("ignored"); }
    else { await end(); await safe(); }
    await h.advance(30 * MIN);
    expect((await h.trip()).status).toBe("safe");
    if (order === "safe first") expect(count(CONTACT, ALERT)).toBe(0);
    else expect(h.last(CONTACT).text).toMatch(/^Ama is safe/);
  });

  test("a tap after the alert sends the all-clear", async () => {
    await h.startTrip();
    await h.advance(70 * MIN);
    await h.press(TRAVELLER, "I'm safe");
    expect(h.last(CONTACT).text).toMatch(/^Ama is safe/);
    expect(h.last(TRAVELLER).text).toBe("Welcome home. Glad you're safe. I've told Kofi.");
  });

  test("the contact can close the trip after reaching them", async () => {
    await h.startTrip();
    await h.press(TRAVELLER, "Send help now");
    expect(h.last(CONTACT).text).toContain("Ama asked for help. Please call them now. They tapped the help button at 8:00 pm, Accra time.");
    await h.press(CONTACT, "I've reached them");
    expect((await h.trip()).status).toBe("safe");
    expect(h.last(TRAVELLER).text).toContain("Kofi says they've reached you");
  });

  test("repeats the alert, three in total, until acknowledged", async () => {
    await h.startTrip();
    await h.advance(120 * MIN);
    expect(count(CONTACT, ALERT)).toBe(3);
  });

  test("a stranger can't use anyone's buttons, and roles don't mix", async () => {
    await h.startTrip();
    const { _id } = await h.trip();
    for (const action of ["safe", "more", "help", "cancel", "ack", "reached"]) {
      await h.tap(STRANGER, `t:${action}:${_id}`);
    }
    await h.tap(CONTACT, `t:safe:${_id}`);
    expect(await h.trip()).toMatchObject({ status: "active", extensions: 0 });
    await h.press(TRAVELLER, "Send help now");
    await h.tap(TRAVELLER, `t:ack:${_id}`);
    expect((await h.trip()).acknowledgedAt).toBeUndefined();
  });

  test("only one open trip at a time", async () => {
    await h.startTrip();
    await h.say(TRAVELLER, "going to Tema, home by 11");
    expect(h.last(TRAVELLER).text).toMatch(/already have a trip running/);
  });

  test("asks for a missing time and never guesses", async () => {
    await h.say(TRAVELLER, "Going to Madina");
    expect(h.last(TRAVELLER).text).toMatch(/^When should I check on you\?/);
    await h.press(TRAVELLER, "1 hour");
    expect(h.last(TRAVELLER).text).toMatch(/Going to: Madina I check on you: at 9:00 pm, Accra time/);
  });

  test("a stale confirm screen can't start a trip in the past", async () => {
    await h.say(TRAVELLER, "going to Madina in 5 minutes");
    await h.advance(6 * MIN);
    await h.press(TRAVELLER, "Start trip");
    expect((await h.trip()).status).toBe("draft");
    expect(h.last(TRAVELLER).text).toMatch(/That time has passed/);
  });

  test("an unused draft expires", async () => {
    await h.say(TRAVELLER, "going to Madina, home by 9");
    await h.advance(31 * MIN);
    expect((await h.trip()).status).toBe("cancelled");
  });

  test("the alert shows the newest location and its age", async () => {
    await h.startTrip();
    const at = Math.floor(Date.now() / 1000);
    const place = (latitude: number, date: number) =>
      ({ message_id: 9, date: at, edit_date: date, from: TRAVELLER, chat: { id: TRAVELLER.id, type: "private" }, location: { latitude, longitude: -0.2 } });
    await h.deliver({ message: place(5.55, at) });
    await h.deliver({ edited_message: place(5.6, at + 60) });
    await h.deliver({ edited_message: place(5.5, at + 30) }); // arrives late
    await h.advance(70 * MIN);
    expect(h.last(CONTACT).text).toMatch(/Last location: 1 hour ago https:\/\/maps\.google\.com\/\?q=5\.6,-0\.2/);
  });
});

describe("when timers never run", () => {
  beforeEach(async () => { await h.addContact(); await h.startTrip(); });

  test("the sweep recovers the check-in, nudge, alert and repeat alert", async () => {
    h.skipTimers(61 * MIN);
    await h.sweep();
    expect((await h.trip()).status).toBe("checking");
    h.skipTimers(6 * MIN);
    await h.sweep();
    expect(h.last(TRAVELLER).text).toMatch(/^Still waiting/);
    h.skipTimers(5 * MIN);
    await h.sweep();
    expect(count(CONTACT, ALERT)).toBe(1);
    h.skipTimers(6 * MIN);
    await h.sweep();
    expect(count(CONTACT, ALERT)).toBe(2);
  });

  test("the sweep resends a message lost mid-send", async () => {
    const id = await h.t.run((ctx) => ctx.db.insert("outbox", {
      key: "lost", chatId: "100", kind: "reply", attempts: 1, status: "sending",
      nextTryAt: Date.now() + MIN, payload: { method: "sendMessage", params: { text: "lost one" } },
    }));
    await h.sweep();
    expect(h.last(TRAVELLER).text).not.toBe("lost one");
    h.skipTimers(2 * MIN);
    await h.sweep();
    expect(h.last(TRAVELLER).text).toBe("lost one");
    expect(await h.t.run((ctx) => ctx.db.get("outbox", id))).toMatchObject({ status: "sent" });
  });
});

describe("when sending fails", () => {
  beforeEach(async () => { await h.addContact(); await h.startTrip(); });
  const failAlerts = (error: unknown) => {
    telegram.fail = (m) => (m.chatId === String(CONTACT.id) && ALERT.test(m.text) ? error : null);
  };

  test("a failed alert is retried and the traveller is told", async () => {
    failAlerts(new Error("network"));
    await h.advance(71 * MIN);
    expect(count(TRAVELLER, /I've alerted Kofi/)).toBe(0);
    expect(count(TRAVELLER, /haven't been able to reach Kofi. I'm still trying/)).toBe(1);
    telegram.fail = null;
    await h.advance(1.5 * MIN);
    expect(count(CONTACT, ALERT)).toBeGreaterThanOrEqual(1);
    expect(count(TRAVELLER, /I've alerted Kofi/)).toBe(1);
  });

  test("waits as long as Telegram asks", async () => {
    let tries = 0;
    telegram.fail = (m) => (ALERT.test(m.text) && ++tries === 1 ? telegramError(429, "Too Many Requests", 30) : null);
    await h.advance(70 * MIN + 25_000);
    expect(tries).toBe(1);
    await h.advance(10_000);
    expect(tries).toBe(2);
  });

  test("no alert goes out after the all-clear", async () => {
    failAlerts(new Error("network"));
    await h.advance(70 * MIN);
    await h.press(TRAVELLER, "I'm safe");
    telegram.fail = null;
    await h.advance(30 * MIN);
    expect(count(CONTACT, ALERT)).toBe(0);
  });

  test("a contact who blocked the bot stops retries, and the traveller is told", async () => {
    failAlerts(telegramError(403, "Forbidden: bot was blocked by the user"));
    await h.advance(70 * MIN);
    expect(count(TRAVELLER, /haven't been able to reach Kofi. Please call/)).toBe(1);
    const statuses = await h.t.run(async (ctx) => (await ctx.db.query("contacts").collect()).map((c) => c.status));
    expect(statuses).toEqual(["blocked"]);
  });

  test("a voice note that won't send doesn't affect the alert", async () => {
    const { _id } = await h.trip();
    await h.t.run((ctx) => ctx.db.patch("trips", _id, { voiceFileId: "file" }));
    telegram.fail = (m) => (m.method === "sendVoice" ? telegramError(400, "wrong file identifier") : null);
    await h.advance(70 * MIN);
    expect(count(CONTACT, ALERT)).toBe(1);
    expect(count(TRAVELLER, /I've alerted Kofi/)).toBe(1);
  });
});

describe("contacts", () => {
  test("no trip can start without an active contact", async () => {
    await h.say(TRAVELLER, "going to Madina, home by 9");
    expect(h.last(TRAVELLER).text).toMatch(/First, choose that person/);
    expect(await h.trip()).toBeNull();
  });

  test("an invite works once, for the person who opened it", async () => {
    const token = await h.invite();
    await h.say(CONTACT, `/start ${token}`);
    await h.say(STRANGER, `/start ${token}`);
    expect(h.last(STRANGER).text).toMatch(/expired or was already used/);
    await h.tap(STRANGER, h.last(CONTACT).buttons["I agree"]);
    expect(count(TRAVELLER, /agreed/)).toBe(0);
    await h.press(CONTACT, "I agree");
    expect(count(TRAVELLER, /Kofi agreed/)).toBe(1);
    await h.say(CONTACT, `/start ${token}`);
    expect(h.last(CONTACT).text).toMatch(/expired or was already used/);
  });

  test("an invite expires after 7 days", async () => {
    const token = await h.invite();
    h.skipTimers(7 * 24 * 60 * MIN + 1);
    await h.say(CONTACT, `/start ${token}`);
    expect(h.last(CONTACT).text).toMatch(/expired or was already used/);
  });

  test("nobody can be their own contact", async () => {
    const token = await h.invite();
    await h.say(TRAVELLER, `/start ${token}`);
    expect(h.last(TRAVELLER).text).toMatch(/your own invite/);
  });

  test("blocking the bot mid-trip tells the traveller at once", async () => {
    await h.addContact();
    await h.startTrip();
    await h.deliver({ my_chat_member: { chat: { id: CONTACT.id, type: "private" }, new_chat_member: { status: "kicked" } } });
    expect(h.last(TRAVELLER).text).toMatch(/can no longer get my messages. I can't alert them about this trip/);
  });

  test("/stop ends alerts, and the next trip is refused", async () => {
    await h.addContact();
    await h.say(TRAVELLER, "going to Madina, home by 9");
    await h.say(CONTACT, "/stop");
    await h.press(TRAVELLER, "Start trip");
    expect((await h.trip()).status).toBe("draft");
    expect(h.last(TRAVELLER).text).toMatch(/First, choose that person/);
  });
});

test("demo trips never send a message", async () => {
  await h.addContact();
  const before = telegram.sent.length;
  await h.t.run(async (ctx) => {
    const user = (await ctx.db.query("users").first())!;
    const contact = (await ctx.db.query("contacts").first())!;
    const id = await ctx.db.insert("trips", {
      userId: user._id, contactId: contact._id, status: "draft", version: 1, extensions: 0,
      alertCount: 0, shareToken: "demo", isDemo: true, dueAt: Date.now() + 10_000,
    });
    const { applyEvent } = await import("../convex/trips");
    await applyEvent(ctx as never, id, { type: "start" });
  });
  await h.advance(2 * MIN);
  expect(await h.trip()).toMatchObject({ status: "alerted", alertCount: 3 });
  expect(telegram.sent).toHaveLength(before);
});

describe("the webhook", () => {
  const post = (secret?: string, body = "{\"update_id\":77}") =>
    h.t.fetch("/telegram", {
      method: "POST", body, headers: secret ? { "X-Telegram-Bot-Api-Secret-Token": secret } : {},
    });
  test("rejects a missing or wrong secret and stores nothing", async () => {
    expect((await post()).status).toBe(401);
    expect((await post("wrong-secret")).status).toBe(401);
    expect(await h.t.run((ctx) => ctx.db.query("updates").first())).toBeNull();
  });
  test("accepts the right one and clears the payload after handling it", async () => {
    expect((await post("right-secret")).status).toBe(200);
    await h.settle();
    const row = await h.t.run((ctx) => ctx.db.query("updates").first());
    expect(row).toMatchObject({ updateId: 77 });
    expect(row).not.toHaveProperty("payload");
  });
});
