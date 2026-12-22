import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CONTACT, MIN, setup, STRANGER, TRAVELLER } from "./helpers";

vi.mock("../convex/lib/sendTelegram", async () => ({ sendTelegram: (await import("./helpers")).fakeSend }));

let h: ReturnType<typeof setup>;
beforeEach(() => { h = setup(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Every row in every table that mentions this person. */
const traces = (id: number, name: string) => h.t.run(async (ctx) => {
  const found: string[] = [];
  for (const table of ["users", "contacts", "trips", "events", "outbox", "calls", "sound"] as const) {
    for (const row of await ctx.db.query(table).collect()) {
      const values = Object.values(row).map(String);
      if (values.includes(String(id)) || values.includes(name)) found.push(table);
    }
  }
  return found;
});
const count = (table: "users" | "trips" | "events" | "calls" | "contacts") =>
  h.t.run(async (ctx) => (await ctx.db.query(table).collect()).length);
async function erase(who: typeof TRAVELLER) {
  await h.say(who, "/privacy");
  await h.press(who, "Delete my data");
  await h.press(who, "Yes, delete it all");
}

test("asking about privacy stores nothing about a stranger", async () => {
  await h.say(STRANGER, "/privacy");
  expect(h.last(STRANGER).text).toMatch(/^I don't keep anything about you/);
  expect(await count("users")).toBe(0);
});

test("shows what is kept, for the traveller and the contact", async () => {
  await h.addContact();
  await h.startTrip();
  await h.say(TRAVELLER, "/privacy");
  expect(h.last(TRAVELLER).text).toContain("Your trusted contact: Kofi You're the contact for: nobody Trips: 1 Trips that still have details: 1");
  await h.say(CONTACT, "/privacy");
  expect(h.last(CONTACT).text).toContain("Your Telegram name: Kofi");
  expect(h.last(CONTACT).text).toContain("You're the contact for: Ama");
});

test("deleting removes the traveller everywhere and tells the contact", async () => {
  await h.addContact();
  for (let i = 0; i < 30; i++) {
    await h.t.run(async (ctx) => {
      const user = (await ctx.db.query("users").first())!;
      await ctx.db.insert("trips", { userId: user._id, status: "safe", endedAt: 1, version: 1, extensions: 0, alertCount: 0, shareToken: `t${i}`, isDemo: false });
    });
  }
  await h.startTrip();
  await h.press(TRAVELLER, "Send help now");
  await h.press(TRAVELLER, "I'm safe");
  await erase(TRAVELLER);
  await h.settle();
  expect(h.last(TRAVELLER).text).toMatch(/^Your data is deleted/);
  expect(h.last(CONTACT).text).toMatch(/^You're no longer Ama's trusted contact/);
  for (const table of ["users", "trips", "events", "calls", "contacts"] as const) expect(await count(table)).toBe(0);
  // Only records of today's replies are left, and those go within a day.
  expect(new Set(await traces(TRAVELLER.id, "Ama"))).toEqual(new Set(["outbox"]));
  h.skipTimers(25 * 60 * MIN);
  await h.sweep();
  expect(await traces(TRAVELLER.id, "Ama")).toEqual([]);
  expect(await traces(CONTACT.id, "Kofi")).toEqual([]);
});

test("a running trip can't be deleted by accident", async () => {
  await h.addContact();
  await h.startTrip();
  await erase(TRAVELLER);
  expect(h.last(TRAVELLER).text).toMatch(/^You have a trip running/);
  expect((await h.trip()).status).toBe("active");
  await h.advance(70 * MIN);
  expect(h.last(CONTACT).text).toMatch(/^Ama hasn't checked in/);
});

test("a contact who deletes their data is gone, and the traveller is told", async () => {
  await h.addContact();
  await h.startTrip();
  await erase(CONTACT);
  expect(h.last(TRAVELLER).text).toMatch(/^Kofi can no longer get my messages. I can't alert them about this trip/);
  expect(await count("contacts")).toBe(0);
  await h.advance(70 * MIN);
  expect(h.to(CONTACT).some((m) => /hasn't checked in/.test(m.text))).toBe(false);
  expect(h.last(TRAVELLER).text).toMatch(/haven't been able to reach/);
});

test("a message that could not be processed is deleted after two days", async () => {
  await h.t.run((ctx) => ctx.db.insert("updates", { updateId: 999_999, receivedAt: Date.now(), payload: { text: "private" } }));
  await h.sweep();
  const left = () => h.t.run((ctx) => ctx.db.query("updates").withIndex("by_updateId", (q) => q.eq("updateId", 999_999)).collect());
  expect(await left()).toHaveLength(1);
  h.skipTimers(49 * 60 * MIN);
  await h.sweep();
  expect(await left()).toHaveLength(0);
});

test("changing your mind deletes nothing", async () => {
  await h.addContact();
  await h.say(TRAVELLER, "/privacy");
  await h.press(TRAVELLER, "Delete my data");
  await h.press(TRAVELLER, "Keep my data");
  expect(await count("users")).toBe(1);
  expect(await count("contacts")).toBe(1);
});
