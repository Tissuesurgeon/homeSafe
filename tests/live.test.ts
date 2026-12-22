import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { CONTACT, MIN, setup, telegram, telegramError, TRAVELLER } from "./helpers";

vi.mock("../convex/lib/sendTelegram", async () => ({ sendTelegram: (await import("./helpers")).fakeSend }));

let h: ReturnType<typeof setup>;
beforeEach(async () => {
  h = setup();
  rateLimiterTest.register(h.t as never);
  process.env.APP_URL = "https://example.com";
  await h.addContact();
  await h.startTrip();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete process.env.APP_URL; });

const bytes = () => new Uint8Array(8004).fill(7).buffer;
const link = (p: typeof CONTACT, label: string) => h.to(p).findLast((m) => label in m.buttons)!.buttons[label].split("/").at(-1)!;
const soundRows = () => h.t.run(async (ctx) => (await ctx.db.query("sound").collect()).length);
const rings = () => h.to(CONTACT).filter((m) => /is live. Listen now/.test(m.text)).length;
async function askForHelp() {
  await h.press(TRAVELLER, "Send help now");
  return { mic: link(TRAVELLER, "Let Kofi listen"), ear: link(CONTACT, "Listen live") };
}
const speak = (token: string) => h.t.mutation(api.live.push, { token, bytes: bytes() });

test("the help alert goes out without the microphone page", async () => {
  await askForHelp();
  expect(h.last(CONTACT).text).toMatch(/^Ama asked for help. Listen before you call. They tapped the help button at 8:00 pm, Accra time/);
  await h.advance(4 * MIN);
  expect(rings()).toBe(0);
});

test("a missed check-in still says to call, with no live sound", async () => {
  await h.advance(70 * MIN);
  expect(h.last(CONTACT).text).toMatch(/^Ama hasn't checked in. Please call them now/);
  expect(h.last(CONTACT).buttons).not.toHaveProperty("Listen live");
  expect(await h.t.run((ctx) => ctx.db.query("calls").first())).toBeNull();
});

test("each link does only its own job", async () => {
  const { mic, ear } = await askForHelp();
  const { shareToken } = await h.trip();
  expect(await h.t.mutation(api.live.start, { token: ear })).toBe(false);
  expect(await speak(ear)).toBe("stop");
  expect(await speak(mic)).toBe("stop"); // not started
  expect(await h.t.mutation(api.live.start, { token: mic })).toBe(true);
  expect(await speak(mic)).toBe("ok");
  for (const token of [mic, shareToken, "0".repeat(32), ""]) {
    expect(await h.t.query(api.live.pieces, { token, after: null })).toEqual([]);
    expect(await h.t.query(api.live.listen, { token })).toBeNull();
  }
  expect(await speak(shareToken)).toBe("stop");
  expect(await h.t.query(api.live.pieces, { token: ear, after: null })).toMatchObject([{ seq: 0 }]);
  const shown = JSON.stringify([await h.t.query(api.live.listen, { token: ear }), await h.t.query(api.live.mic, { token: mic })]);
  const trip = await h.trip();
  for (const secret of [mic, ear, shareToken, trip._id, trip.userId!, trip.contactId!]) expect(shown).not.toContain(secret);
});

test("the listener gets only what's new, in order", async () => {
  const { mic, ear } = await askForHelp();
  await h.t.mutation(api.live.start, { token: mic });
  for (let i = 0; i < 5; i++) await speak(mic);
  const seqs = async (after: number | null) => (await h.t.query(api.live.pieces, { token: ear, after })).map((p) => p.seq);
  expect(await seqs(null)).toEqual([3, 4]);
  expect(await seqs(1)).toEqual([2, 3, 4]);
  expect(await seqs(4)).toEqual([]);
});

test("the contact is buzzed at most three times", async () => {
  const { mic } = await askForHelp();
  await h.t.mutation(api.live.start, { token: mic });
  await speak(mic);
  await h.settle();
  expect(rings()).toBe(1);
  await h.advance(3 * MIN);
  await speak(mic);
  await h.advance(MIN);
  expect(rings()).toBe(3);
});

test("answering stops the buzzing", async () => {
  const { mic, ear } = await askForHelp();
  await h.t.mutation(api.live.start, { token: mic });
  await speak(mic);
  await h.settle();
  await h.t.mutation(api.live.heard, { token: ear });
  await h.advance(MIN);
  expect(rings()).toBe(1);
  expect((await h.t.query(api.live.mic, { token: mic }))!.listenerAt).toBeDefined();
});

test.each([["I'm safe", TRAVELLER], ["I've reached them", CONTACT]] as const)("%s ends the sound and deletes it", async (label, who) => {
  const { mic, ear } = await askForHelp();
  await h.t.mutation(api.live.start, { token: mic });
  await speak(mic);
  await h.press(who, label);
  expect(await soundRows()).toBe(0);
  expect(await speak(mic)).toBe("stop");
  expect(await h.t.mutation(api.live.start, { token: mic })).toBe(false);
  expect(await h.t.query(api.live.listen, { token: ear })).toMatchObject({ ended: true, safe: true });
  expect((await h.t.query(api.live.listen, { token: ear }))!.from).toBeUndefined();
  vi.advanceTimersByTime(24 * 60 * MIN + MIN);
  await h.settle();
  expect(await h.t.query(api.live.listen, { token: ear })).toBeNull();
});

test("old sound is deleted while live, and after a phone dies", async () => {
  const { mic } = await askForHelp();
  await h.t.mutation(api.live.start, { token: mic });
  await speak(mic);
  await speak(mic);
  h.skipTimers(61_000);
  await speak(mic);
  expect(await soundRows()).toBe(1);
  h.skipTimers(61_000);
  await h.sweep();
  expect(await soundRows()).toBe(0);
});

test("stop, the 30-minute limit, size and speed are all enforced", async () => {
  const { mic } = await askForHelp();
  const start = () => h.t.mutation(api.live.start, { token: mic });
  await start();
  await speak(mic);
  await h.t.mutation(api.live.stop, { token: mic });
  expect(await soundRows()).toBe(0);
  expect(await speak(mic)).toBe("stop");
  await start();
  expect(await h.t.mutation(api.live.push, { token: mic, bytes: new ArrayBuffer(20_000) })).toBe("skipped");
  const results = [];
  for (let i = 0; i < 45; i++) results.push(await speak(mic));
  expect(results).toContain("skipped");
  h.skipTimers(31 * MIN);
  expect(await speak(mic)).toBe("stop");
  await start();
  expect(await speak(mic)).toBe("ok");
});

test("a page button Telegram refuses becomes an ordinary link", async () => {
  telegram.fail = (m) => (m.html ? telegramError(400, "BUTTON_TYPE_INVALID") : null);
  const { ear } = await askForHelp();
  expect(h.last(CONTACT).buttons["Listen live"]).toBe(`https://example.com/listen/${ear}`);
});

test("demo trips never create a call", async () => {
  const token = (await h.t.mutation(api.demo.start, {}))!;
  await h.t.mutation(api.demo.tap, { token, action: "help" });
  expect((await h.t.query(api.tripPage.get, { token }))!.status).toBe("alerted");
  expect(await h.t.run((ctx) => ctx.db.query("calls").first())).toBeNull();
  await h.t.mutation(internal.timers.sweep, {});
});
