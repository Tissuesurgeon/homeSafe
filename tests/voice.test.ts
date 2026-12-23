import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { detailsFrom, readTrip } from "../convex/lib/extractTrip";
import { CONTACT, MIN, setup, START, telegram, TRAVELLER } from "./helpers";

const speech = vi.hoisted(() => ({ transcribe: vi.fn() }));
vi.mock("../convex/lib/sendTelegram", async () => ({ sendTelegram: (await import("./helpers")).fakeSend }));
vi.mock("../convex/lib/transcribe", () => speech);

const NOTE = "Leaving Osu in a blue Corolla, going to Madina, home by 9.";
const FIELDS = { from: "Osu", to: "Madina", vehicle: "blue Corolla", arrivalPhrase: "by 9" };
let h: ReturnType<typeof setup>;
let model: () => Response;
const answer = (content: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }));

beforeEach(async () => {
  h = setup();
  process.env.ASSEMBLYAI_API_KEY = "test";
  model = () => answer(FIELDS);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.includes("llmgw")) return model();
    if (url.includes("/file/bot")) return new Response(new Uint8Array([1, 2, 3]));
    return new Response(JSON.stringify({ ok: true, result: { file_path: "voice/1.oga" } }));
  }));
  speech.transcribe.mockReset().mockResolvedValue(NOTE);
  await h.addContact();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const speak = (duration = 6) => h.say(TRAVELLER, undefined as never, { voice: { file_id: "voice-1", duration } });

test("the example voice note fills the confirm screen", async () => {
  await speak();
  expect(h.last(TRAVELLER).text).toBe(
    "Have I got this right? Trip: Osu to Madina In: blue Corolla I check on you: at 9:00 pm, Accra time No answer? I alert Kofi: at 9:10 pm When you start, I'll tell Kofi about this trip.",
  );
  expect((await h.trip()).status).toBe("draft"); // nothing starts without a tap
});

test("the contact gets the voice note after the alert", async () => {
  await speak();
  await h.press(TRAVELLER, "Start trip");
  await h.advance(70 * MIN);
  expect(h.to(CONTACT).slice(-2).map((m) => m.method)).toEqual(["sendMessage", "sendVoice"]);
});

test.each([
  ["throws", () => speech.transcribe.mockRejectedValue(new Error("down"))],
  ["hears nothing", () => speech.transcribe.mockResolvedValue(null)],
  ["hears no trip", () => { speech.transcribe.mockResolvedValue("Hello hello"); model = () => answer({ from: "", to: "", vehicle: "", arrivalPhrase: "" }); }],
])("asks for text when transcription %s", async (_name, arrange) => {
  arrange();
  await speak();
  expect(h.last(TRAVELLER).text).toMatch(/Please type where you're going/);
  await h.advance(2 * MIN);
  expect(h.to(TRAVELLER).filter((m) => /Please type where/.test(m.text))).toHaveLength(1);
});

test("falls back to plain rules when the model fails", async () => {
  model = () => new Response("busy", { status: 503 });
  await speak();
  expect(h.last(TRAVELLER).text).toMatch(/Trip: Osu to Madina In: blue Corolla I check on you: at 9:00 pm, Accra time/);
});

test("asks when no time was said", async () => {
  speech.transcribe.mockResolvedValue("Going to Madina");
  model = () => answer({ from: "", to: "Madina", vehicle: "", arrivalPhrase: "" });
  await speak();
  expect(h.last(TRAVELLER).text).toMatch(/^When should I check on you\?/);
  await h.press(TRAVELLER, "1 hour");
  expect(h.last(TRAVELLER).text).toMatch(/Going to: Madina/);
});

test("a typed trip replaces a voice note still being read", async () => {
  let finish = (_: string) => {};
  speech.transcribe.mockReturnValue(new Promise<string>((r) => { finish = r; }));
  const message = { message_id: 1, date: START / 1000, from: TRAVELLER, chat: { id: TRAVELLER.id, type: "private" } };
  await h.receive({ update_id: 900, message: { ...message, voice: { file_id: "v", duration: 5 } } });
  await h.receive({ update_id: 901, message: { ...message, text: "going to Tema, home by 10" } });
  finish(NOTE);
  await h.settle();
  await h.settle();
  expect(await h.trip()).toMatchObject({ to: "Tema" });
});

test("refuses very long notes", async () => {
  await speak(300);
  expect(h.last(TRAVELLER).text).toMatch(/too long/);
  expect(speech.transcribe).not.toHaveBeenCalled();
});

describe("the model can't set the time by itself", () => {
  const due = (arrivalPhrase: string, transcript: string) =>
    detailsFrom({ ...FIELDS, arrivalPhrase }, transcript, START, "Africa/Accra").dueAt;
  test("a bare time still works", () => expect(due("9:30", "I should be home 9:30")).toBe(START + 90 * MIN));
  test("invented words are ignored", () => expect(due("by 11", "Going to Madina")).toBeUndefined());
  test("tomorrow is not tonight", () => expect(due("by 9", "Home by 9 tomorrow")).toBeUndefined());
});

test("the wrong shape from the model falls back", async () => {
  model = () => answer({ from: 5 });
  expect(await readTrip(NOTE, START, "Africa/Accra", "k")).toMatchObject({ to: "Madina", dueAt: START + 60 * MIN });
  expect(telegram.sent.length).toBeGreaterThan(0);
});
