import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { demoChats } from "../convex/lib/demoChat";
import { CONTACT, MIN, setup, telegram, TRAVELLER } from "./helpers";

vi.mock("../convex/lib/sendTelegram", async () => ({ sendTelegram: (await import("./helpers")).fakeSend }));

let h: ReturnType<typeof setup>;
beforeEach(() => { h = setup(); rateLimiterTest.register(h.t as never); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const page = async () => h.t.query(api.tripPage.get, { token: (await h.trip()).shareToken });

test("the trip page exposes no private IDs", async () => {
  await h.addContact();
  await h.startTrip();
  const { _id } = await h.trip();
  await h.t.run((ctx) => ctx.db.patch("trips", _id, {
    transcript: "secret words", voiceFileId: "secret-file", lastLocation: { lat: 5.6, lng: -0.2, at: 1 },
  }));
  const shown = await page();
  expect(Object.keys(shown!).filter((k) => shown![k as keyof typeof shown] !== undefined).sort()).toEqual([
    "dueAt", "from", "graceUntil", "lastLocation", "name", "status", "timeZone", "to", "vehicle",
  ]);
  const text = JSON.stringify(shown);
  const trip = await h.trip();
  for (const secret of [_id, trip.userId!, trip.contactId!, "secret", "Kofi"]) {
    expect(text).not.toContain(secret);
  }
  const values = Object.values(shown!).map(String);
  for (const { id } of [TRAVELLER, CONTACT]) expect(values).not.toContain(String(id));
});

test("a draft has no page, and a wrong token shows nothing", async () => {
  await h.addContact();
  await h.say(TRAVELLER, "going to Madina, home by 9");
  expect(await page()).toBeNull();
  expect(await h.t.query(api.tripPage.get, { token: "0".repeat(32) })).toBeNull();
});

test("the page closes and details are deleted 24 hours after the trip ends", async () => {
  await h.addContact();
  await h.startTrip();
  const { _id } = await h.trip();
  await h.t.run((ctx) => ctx.db.patch("trips", _id, {
    transcript: "words", voiceFileId: "file", lastLocation: { lat: 5.6, lng: -0.2, at: 1 },
  }));
  await h.say(TRAVELLER, "safe");
  expect(await page()).toMatchObject({ status: "safe" });
  expect(await page()).not.toHaveProperty("lastLocation");
  vi.advanceTimersByTime(24 * 60 * MIN - 5 * MIN);
  await h.settle();
  expect(await page()).not.toBeNull();
  vi.advanceTimersByTime(6 * MIN);
  await h.settle();
  expect(await page()).toBeNull();
  const trip = await h.trip();
  for (const field of ["from", "to", "vehicle", "transcript", "voiceFileId", "lastLocation"]) {
    expect(trip).not.toHaveProperty(field);
  }
});

test("the sweep deletes a finished trip whose deletion was missed", async () => {
  await h.addContact();
  await h.startTrip();
  const { _id } = await h.trip();
  await h.t.run((ctx) => ctx.db.patch("trips", _id, { status: "safe", endedAt: Date.now() - 25 * 60 * MIN }));
  await h.t.mutation(internal.timers.sweep, {});
  await h.settle();
  expect(await h.trip()).not.toHaveProperty("to");
  expect(await page()).toBeNull();
});

test("the demo alerts at 30 seconds, sends nothing, then deletes itself", async () => {
  const token = (await h.t.mutation(api.demo.start, {}))!;
  const chats = async () => {
    const view = (await h.t.query(api.demo.view, { token }))!;
    return demoChats(view.trip, view.events, "Africa/Accra");
  };
  expect((await chats()).traveller.at(-1)!.title).toBe("Safe travels. I'll check on you in 10 seconds.");
  await h.advance(10_000);
  expect((await chats()).traveller.at(-1)!.title).toBe("Home safe?");
  await h.advance(10_000);
  expect((await chats()).traveller.at(-1)!.body).toBe("I'll alert Sam in 10 seconds.");
  // Only the news that the trip started.
  expect((await chats()).contact.map((m) => m.title)).toEqual(["Maya has started a trip."]);
  await h.advance(10_000);
  expect((await chats()).contact.at(-1)!.title).toMatch(/^Maya hasn't checked in/);
  await h.t.mutation(api.demo.tap, { token, action: "ack" });
  await h.t.mutation(api.demo.tap, { token, action: "safe" });
  expect((await chats()).contact.at(-1)!.title).toMatch(/^Maya is safe/);
  expect(telegram.sent).toHaveLength(0);
  expect(JSON.stringify(await h.t.query(api.demo.view, { token }))).not.toContain((await h.trip())._id);
  vi.advanceTimersByTime(61 * MIN);
  await h.settle();
  expect(await h.trip()).toBeNull();
  expect(await h.t.query(api.demo.view, { token })).toBeNull();
});

test("the demo's alert carries the voice note, and the location only if it was shared", async () => {
  const token = (await h.t.mutation(api.demo.start, {}))!;
  const started = (await h.t.query(api.demo.view, { token }))!;
  const buttons = (sharedAt?: number) =>
    JSON.stringify(demoChats(started.trip, started.events, "UTC", sharedAt).traveller[0].buttons);
  expect(buttons()).toContain("Allow my location");
  expect(buttons(Date.now())).not.toContain("Allow my location");

  await h.t.mutation(api.demo.tap, { token, action: "help" });
  const { trip, events } = (await h.t.query(api.demo.view, { token }))!;
  const alert = (sharedAt?: number) => demoChats(trip, events, "UTC", sharedAt).contact[1];
  expect(alert().voice).toContain("silver taxi");
  expect(JSON.stringify(alert().card)).not.toContain("Last location");
  expect(JSON.stringify(alert(trip.alertedAt! - 5_000).card)).toContain("Last location");
  // Shared too late to have been in this alert.
  expect(JSON.stringify(alert(trip.alertedAt! + 5_000).card)).not.toContain("Last location");
});

test("demo buttons can't touch a real trip", async () => {
  await h.addContact();
  await h.startTrip();
  const { shareToken: token } = await h.trip();
  await h.t.mutation(api.demo.tap, { token, action: "safe" });
  expect((await h.trip()).status).toBe("active");
  expect(await h.t.query(api.demo.view, { token })).toBeNull();
});

test("demo trips are limited", async () => {
  const results = [];
  for (let i = 0; i < 31; i++) results.push(await h.t.mutation(api.demo.start, {}));
  expect(results.filter(Boolean)).toHaveLength(30);
  expect(results[30]).toBeNull();
});
