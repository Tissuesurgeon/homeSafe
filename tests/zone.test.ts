import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { EXAMPLE_NOTE } from "../convex/lib/messages";
import { parseTrip } from "../convex/lib/parseTrip";
import { cleanZone, findZone, parseArrival, zoneName } from "../convex/lib/time";
import { CONTACT, MIN, setup, STRANGER, TRAVELLER } from "./helpers";

vi.mock("../convex/lib/sendTelegram", async () => ({ sendTelegram: (await import("./helpers")).fakeSend }));

describe("'home by 9' means 9 where the traveller is", () => {
  const due = (now: string, zone: string) => new Date(parseArrival("home by 9", Date.parse(now), zone)!).toISOString().slice(0, 16);
  test.each([
    ["America/New_York", "2026-12-22T23:30Z", "2026-12-23T02:00"],
    ["Europe/London", "2026-07-01T18:00Z", "2026-07-01T20:00"],
    ["Asia/Kolkata", "2026-12-22T14:00Z", "2026-12-22T15:30"],
    ["Pacific/Auckland", "2026-12-22T06:00Z", "2026-12-22T08:00"],
    // Clocks change overnight, between leaving and arriving.
    ["America/New_York", "2026-03-08T03:00Z", "2026-03-08T13:00"],
    ["America/New_York", "2026-11-01T03:00Z", "2026-11-01T14:00"],
    ["Europe/London", "2026-03-28T22:00Z", "2026-03-29T08:00"],
    ["Pacific/Auckland", "2026-09-26T10:00Z", "2026-09-26T20:00"],
  ])("%s at %s", (zone, now, expected) => expect(due(now, zone)).toBe(expected));
});

test("finds a zone from what people type", () => {
  expect(findZone("Europe/London")).toBe("Europe/London");
  expect(findZone("london")).toBe("Europe/London");
  expect(findZone(" new  york ")).toBe("America/New_York");
  expect(zoneName(findZone("Kolkata")!)).toBe("Kolkata time");
  expect(zoneName("Asia/Calcutta")).toBe("Kolkata time");
  expect(zoneName("Etc/UTC")).toBe("UTC");
  for (const bad of ["Nowhere", "Mars/Base", "+05:00", "Etc/GMT+5", "", "../etc", "a".repeat(99)]) expect(findZone(bad)).toBeNull();
  expect(cleanZone("Europe/London'; drop")).toBeNull();
});

test("the example trip reads correctly", () => {
  const now = Date.parse("2026-12-22T20:00Z");
  expect(parseTrip(EXAMPLE_NOTE, now, "UTC")).toEqual({
    from: "the station", to: "Park Street", vehicle: "silver taxi", dueAt: now + 60 * MIN,
  });
});

describe("in the bot", () => {
  let h: ReturnType<typeof setup>;
  beforeEach(() => { h = setup(); process.env.APP_URL = "https://home.test"; });
  afterEach(() => { delete process.env.APP_URL; vi.useRealTimers(); vi.unstubAllGlobals(); });

  const agree = async () => {
    const token = await h.invite();
    await h.say(CONTACT, `/start ${token}`);
    await h.press(CONTACT, "I agree");
  };
  const link = () => h.to(TRAVELLER).findLast((m) => "Set my time zone" in m.buttons || "Change my time zone" in m.buttons)!;
  const token = () => Object.values(link().buttons)[0].split("/zone/")[1];
  const set = (t: string, timeZone: string) => h.t.mutation(api.zone.set, { token: t, timeZone });
  const trips = () => h.t.run(async (ctx) => (await ctx.db.query("trips").collect()).length);

  test("asked when the contact agrees, and the page finishes the job", async () => {
    await agree();
    expect(h.last(TRAVELLER).text).toMatch(/^Kofi agreed to be your trusted contact. One last thing: your time zone/);
    expect(await set(token(), "America/New_York")).toBe(true);
    await h.settle();
    expect(h.last(TRAVELLER).text).toMatch(/^You're on New York time. It's 3:00 pm. Where are you going/);
    await h.say(TRAVELLER, "going to Park Street, home by 9");
    expect(h.last(TRAVELLER).text).toContain("I check on you: at 9:00 pm, New York time");
    expect((await h.trip()).dueAt).toBe(Date.parse("2026-12-23T02:00Z"));
  });

  test("no trip can be planned before it is set", async () => {
    await agree();
    await h.say(TRAVELLER, "going to Park Street, home by 9");
    expect(h.last(TRAVELLER).text).toMatch(/^What time is it where you are/);
    await h.say(TRAVELLER, "/trip");
    expect(h.last(TRAVELLER).text).toMatch(/^What time is it where you are/);
    await h.deliver({ message: { message_id: 1, date: Date.now() / 1000, from: TRAVELLER, chat: { id: TRAVELLER.id, type: "private" }, voice: { file_id: "v", duration: 4 } } });
    expect(h.last(TRAVELLER).text).toMatch(/^What time is it where you are/);
    expect(await trips()).toBe(0);
  });

  test("a draft from before the question can't start on the wrong clock", async () => {
    await h.addContact();
    await h.say(TRAVELLER, "going to Park Street, home by 9");
    await h.t.run(async (ctx) => { const u = (await ctx.db.query("users").first())!; await ctx.db.patch("users", u._id, { zoneSetAt: undefined }); });
    await h.press(TRAVELLER, "Start trip");
    expect((await h.trip()).status).toBe("draft");
    await set(token(), "Asia/Kolkata");
    await h.settle();
    expect(h.last(TRAVELLER).text).toMatch(/^When should I check on you/);
    await h.press(TRAVELLER, "Start trip");
    expect((await h.trip()).status).toBe("draft");
    await h.press(TRAVELLER, "30 min");
    await h.press(TRAVELLER, "Start trip");
    expect((await h.trip()).status).toBe("active");
  });

  test("bad, used and expired links are refused", async () => {
    await agree();
    const good = token();
    expect(await set(good, "Mars/Base")).toBe(false);
    expect(await set("0".repeat(32), "Europe/London")).toBe(false);
    expect(await set("", "Europe/London")).toBe(false);
    expect(await set(good, "Europe/London")).toBe(true);
    expect(await set(good, "Asia/Tokyo")).toBe(false);
    expect(await h.t.query(api.zone.get, { token: good })).toBeNull();
    await h.say(TRAVELLER, "/timezone");
    expect(h.last(TRAVELLER).text).toMatch(/^You're on London time/);
    const later = token();
    h.skipTimers(25 * 60 * MIN);
    expect(await set(later, "Asia/Tokyo")).toBe(false);
  });

  test("a link only changes its own person", async () => {
    await agree();
    const mine = token();
    await h.say(STRANGER, "/timezone Tokyo");
    await set(mine, "Europe/London");
    const zones = await h.t.run(async (ctx) => (await ctx.db.query("users").collect()).map((u) => [u.name, u.timeZone]));
    expect(zones).toContainEqual(["Ama", "Europe/London"]);
    expect(zones).toContainEqual(["Yaw", "Asia/Tokyo"]);
  });

  test("changing zone during a trip moves nothing", async () => {
    await h.addContact();
    await h.startTrip();
    const { dueAt, version } = await h.trip();
    await h.say(TRAVELLER, "/timezone New York");
    expect(h.last(TRAVELLER).text).toMatch(/New York time.*keeps its check-in time/);
    expect(await h.trip()).toMatchObject({ dueAt, version, status: "active" });
    await h.advance(70 * MIN);
    expect(h.last(CONTACT).text).toContain("They expected to be home by 4:00 pm, New York time");
  });

  test("a place it doesn't know changes nothing", async () => {
    await h.addContact();
    await h.say(TRAVELLER, "/timezone Narnia");
    expect(h.last(TRAVELLER).text).toMatch(/^I don't know that place/);
    await h.say(TRAVELLER, "/privacy");
    expect(h.last(TRAVELLER).text).toContain("Your time zone: Accra time");
  });
});
