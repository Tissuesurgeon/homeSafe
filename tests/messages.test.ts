import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { toParams, toPlainParams } from "../convex/lib/messages";
import { CONTACT, MIN, setup, telegram, telegramError, TRAVELLER } from "./helpers";

vi.mock("../convex/lib/sendTelegram", async () => ({ sendTelegram: (await import("./helpers")).fakeSend }));

let h: ReturnType<typeof setup>;
beforeEach(() => { h = setup(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete process.env.APP_URL; });

const message = {
  picture: "alert" as const, title: "Tom & <b>Jerry</b>",
  card: [{ label: "Last location", value: "1 minute ago", at: 5000, href: 'https://maps.google.com/?q=1,2"' }],
  buttons: [[{ text: "Go", data: "x", style: "danger" as const }]],
};

test("names and places can't break the formatting", () => {
  expect(toParams(message).text).toBe(
    '<b>Tom &amp; &lt;b&gt;Jerry&lt;/b&gt;</b>\n\n<blockquote>Last location: <b><tg-time unix="5" format="r">1 minute ago</tg-time></b>' +
      '\n<a href="https://maps.google.com/?q=1,2&quot;">Open in Maps</a></blockquote>',
  );
  expect(toPlainParams(message)).toMatchObject({
    text: 'Tom & <b>Jerry</b>\n\nLast location: 1 minute ago\nhttps://maps.google.com/?q=1,2"',
    reply_markup: { inline_keyboard: [[{ text: "Go", callback_data: "x" }]] },
  });
});

test("pictures appear only once the website is public", () => {
  expect(toParams(message).link_preview_options).toEqual({ is_disabled: true });
  process.env.APP_URL = "https://example.com/";
  expect(toParams(message).link_preview_options).toMatchObject({ url: "https://example.com/cards/alert.jpg" });
});

test("an alert Telegram won't format is sent as plain words", async () => {
  await h.addContact();
  await h.startTrip();
  let refused = 0;
  telegram.fail = (m) => (m.chatId === String(CONTACT.id) && m.html ? (refused++, telegramError(400, "can't parse entities")) : null);
  await h.advance(70 * MIN);
  expect(refused).toBe(1);
  expect(h.last(CONTACT).text).toMatch(/^Ama hasn't checked in. Please call them now/);
  expect(h.last(TRAVELLER).text).toMatch(/^I've alerted Kofi/);
});
