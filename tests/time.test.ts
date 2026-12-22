import { describe, expect, test } from "vitest";
import { parseTrip } from "../convex/lib/parseTrip";
import { formatAge, formatTime, parseArrival } from "../convex/lib/time";

const ACCRA = "Africa/Accra";
const at = (clock: string, day = "2026-12-22") => Date.parse(`${day}T${clock}:00Z`);
const parse = (text: string, clock: string, zone = ACCRA) => {
  const due = parseArrival(text, at(clock), zone);
  return due === null ? null : new Date(due).toISOString().slice(0, 16);
};

describe("'by 9' means the next 9 o'clock", () => {
  test.each([
    ["20:00", "2026-12-22T21:00"],
    ["21:30", "2026-12-23T09:00"],
    ["07:00", "2026-12-22T09:00"],
    ["09:00", "2026-12-22T21:00"],
  ])("said at %s", (now, expected) => expect(parse("home by 9", now)).toBe(expected));
});

test.each([
  ["home by 9pm", "07:00", "2026-12-22T21:00"],
  ["home by 9:30 p.m.", "07:00", "2026-12-22T21:30"],
  ["back at 21:15", "20:00", "2026-12-22T21:15"],
  ["by nine o'clock", "20:00", "2026-12-22T21:00"],
  ["by 7 in the morning", "17:00", "2026-12-23T07:00"],
  ["by half past nine", "20:00", "2026-12-22T21:30"],
  ["by quarter to ten", "20:00", "2026-12-22T21:45"],
  ["by midnight", "20:00", "2026-12-23T00:00"],
  ["by 12", "20:00", "2026-12-23T00:00"],
  ["in 45 minutes", "20:00", "2026-12-22T20:45"],
  ["home in half an hour", "20:00", "2026-12-22T20:30"],
  ["in an hour and a half", "20:00", "2026-12-22T21:30"],
  ["in 1 hour 20 minutes", "20:00", "2026-12-22T21:20"],
  ["I should reach around ten thirty", "20:00", "2026-12-22T22:30"],
  ["by nine fifteen", "20:00", "2026-12-22T21:15"],
  ["by nine oh five", "20:00", "2026-12-22T21:05"],
  ["by nine forty-five pm", "20:00", "2026-12-22T21:45"],
  ["by 10 30", "20:00", "2026-12-22T22:30"],
  ["I go reach like 9:15", "20:00", "2026-12-22T21:15"],
  ["like nine", "20:00", "2026-12-22T21:00"],
  ["give me an hour and a half", "20:00", "2026-12-22T21:30"],
  ["it will take me about 20 minutes", "20:00", "2026-12-22T20:20"],
  ["in forty minutes", "20:00", "2026-12-22T20:40"],
  ["by ten", "20:00", "2026-12-22T22:00"],
  ["leaving at 7, home by 9", "18:30", "2026-12-22T21:00"],
])("%s", (text, now, expected) => expect(parse(text, now)).toBe(expected));

test.each([
  "going to Madina", "soon", "by 9 tomorrow", "bus 45 to Tema", "by 27", "leaving house 12", "",
  "around ten thirty or eleven", "maybe by 9 or 10",
])("unclear: '%s'", (text) => expect(parse(text, "20:00")).toBeNull());

test("uses the user's time zone", () => {
  // 20:00 UTC is 21:00 in Lagos, so the next 9:30 there is 20:30 UTC.
  expect(parse("by 9:30", "20:00", "Africa/Lagos")).toBe("2026-12-22T20:30");
});

test("formats times and ages", () => {
  expect(formatTime(at("21:00"), ACCRA)).toBe("9:00 pm");
  expect(formatAge(14 * 60_000)).toBe("14 minutes ago");
});

test("reads the example trip", () => {
  expect(
    parseTrip("Leaving Osu in a blue Corolla, going to Madina, home by 9.", at("20:00"), ACCRA),
  ).toEqual({ from: "Osu", to: "Madina", vehicle: "blue Corolla", dueAt: at("21:00") });
});

test.each([
  ["from East Legon to Tema by 10pm", { from: "East Legon", to: "Tema" }],
  ["going home in half an hour", { to: "home" }],
  ["Heading to Kumasi on the VIP bus, by 11", { to: "Kumasi", vehicle: "VIP bus" }],
  ["hello", {}],
])("reads '%s'", (text, expected) => {
  const { dueAt: _dueAt, ...details } = parseTrip(text, at("20:00"), ACCRA);
  expect(JSON.parse(JSON.stringify(details))).toEqual(expected);
});
