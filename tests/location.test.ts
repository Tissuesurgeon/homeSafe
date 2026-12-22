import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { CONTACT, MIN, setup, TRAVELLER } from "./helpers";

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

const token = () => h.to(TRAVELLER).findLast((m) => "Allow my location" in m.buttons)!.buttons["Allow my location"].split("/location/")[1];
const send = (t: string, lat: number, lng = -0.2, age = 0) => h.t.mutation(api.location.send, { token: t, lat, lng, age });
const fromTelegram = (latitude: number, date: number) => h.deliver({
  message: { message_id: 9, date, from: TRAVELLER, chat: { id: TRAVELLER.id, type: "private" }, location: { latitude, longitude: -0.2 } },
});

test("a point from the page appears in the alert with its age", async () => {
  expect(await send(token(), 51.501234567)).toBe("ok");
  await h.advance(70 * MIN);
  expect(h.last(CONTACT).text).toMatch(/Last location: 1 hour ago https:\/\/maps\.google\.com\/\?q=51\.50123,-0\.2/);
});

test("the newest point wins, from either place", async () => {
  const start = Date.now();
  await send(token(), 10);
  await fromTelegram(20, start / 1000 - 60); // older
  expect((await h.trip()).lastLocation?.lat).toBe(10);
  await fromTelegram(30, start / 1000 + 60);
  expect((await h.trip()).lastLocation?.lat).toBe(30);
  await send(token(), 40, 0, 5 * MIN); // the phone says this one is old
  expect((await h.trip()).lastLocation?.lat).toBe(30);
  await h.advance(2 * MIN);
  await send(token(), 50);
  expect((await h.trip()).lastLocation?.lat).toBe(50);
});

test("impossible points and wrong links are refused", async () => {
  for (const [lat, lng, age] of [[91, 0, 0], [0, 181, 0], [NaN, 0, 0], [1, 1, -5], [1, 1, 2 * 60 * MIN], [Infinity, 0, 0]]) {
    expect(await send(token(), lat, lng, age)).toBe("skipped");
  }
  const { shareToken } = await h.trip();
  for (const wrong of ["", "0".repeat(32), shareToken]) expect(await send(wrong, 1)).toBe("stop");
  expect((await h.trip()).lastLocation).toBeUndefined();
});

test("the link does nothing else, and never gives the location back", async () => {
  await send(token(), 12.5);
  expect(await h.t.query(api.location.get, { token: token() })).toEqual({ contactName: "Kofi", ended: false });
  await h.press(TRAVELLER, "Send help now");
  expect(await h.t.query(api.live.listen, { token: token() })).toBeNull();
  expect(await h.t.mutation(api.live.start, { token: token() })).toBe(false);
  expect(await h.t.query(api.tripPage.get, { token: token() })).toBeNull();
});

test("sending points moves no timer", async () => {
  const before = await h.trip();
  for (let i = 0; i < 100; i++) { await send(token(), i / 10); }
  const { version, dueAt, status } = await h.trip();
  expect({ version, dueAt, status }).toEqual({ version: before.version, dueAt: before.dueAt, status: "active" });
  await h.advance(70 * MIN);
  expect((await h.trip()).status).toBe("alerted");
});

test("too many points are skipped", async () => {
  const results = [];
  for (let i = 0; i < 20; i++) results.push(await send(token(), i));
  expect(results).toContain("skipped");
});

test("the microphone page can keep it fresh, until the trip ends", async () => {
  await h.press(TRAVELLER, "Send help now");
  const mic = h.last(TRAVELLER).buttons["Let Kofi listen"].split("/live/")[1];
  const point = { token: mic, lat: 5, lng: 6, age: 0 };
  expect(await h.t.mutation(api.live.locate, point)).toBe("ok");
  expect((await h.trip()).lastLocation).toMatchObject({ lat: 5, lng: 6 });
  await h.press(TRAVELLER, "I'm safe");
  expect(await h.t.mutation(api.live.locate, point)).toBe("stop");
  expect(await send(token(), 1)).toBe("stop");
});

test("saying no changes nothing about the alert", async () => {
  await h.advance(70 * MIN);
  expect(h.last(CONTACT).text).toMatch(/^Ama hasn't checked in/);
  expect(h.last(CONTACT).text).not.toContain("Last location");
});

test("the point and the link are gone a day after the trip", async () => {
  const link = token();
  await send(link, 5);
  await h.press(TRAVELLER, "I'm safe");
  expect((await h.t.query(api.location.get, { token: link }))?.ended).toBe(true);
  await h.advance(24 * 60 * MIN + MIN);
  const trip = await h.trip();
  expect(trip.lastLocation).toBeUndefined();
  expect(trip.locationToken).toBeUndefined();
  expect(await h.t.query(api.location.get, { token: link })).toBeNull();
});

test("without a website, the bot explains Telegram's live location", async () => {
  expect(h.last(TRAVELLER).text).toContain("Allow your location");
  await h.press(TRAVELLER, "I'm safe");
  delete process.env.APP_URL;
  await h.startTrip();
  expect(h.last(TRAVELLER).text).toContain("Share Live Location");
});
