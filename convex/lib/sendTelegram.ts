"use node";

import { custom, Spectrum } from "spectrum-ts";
import { telegram } from "spectrum-ts/providers/telegram";

/** Photon has no send timeout of its own, and an alert must never hang. */
const SEND_TIMEOUT_MS = 15_000;

/** Telegram never answered, so the message may or may not have arrived. */
export class SendTimeoutError extends Error {
  constructor() {
    super("Telegram did not answer in time");
    this.name = "SendTimeoutError";
  }
}

export type TelegramMessage = {
  /** A Bot API method that returns a message, such as sendMessage. */
  method: "sendMessage" | "sendVoice" | "sendLocation";
  params: Record<string, unknown>;
};

/**
 * The only place HomeSafe sends messages. Import it from Node actions only.
 *
 * Photon runs in direct mode: with no project ID or secret it never touches
 * the bot's webhook, which belongs to convex/http.ts.
 */
export async function sendTelegram(
  chatId: string,
  message: TelegramMessage,
): Promise<{ messageId: string }> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  if (process.env.SPECTRUM_PROJECT_ID || process.env.SPECTRUM_PROJECT_SECRET) {
    throw new Error("Unset SPECTRUM_PROJECT_*: Photon would replace the bot's webhook");
  }

  const app = await Spectrum({
    providers: [telegram.config({ botToken })],
    options: { logLevel: "error" },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new SendTimeoutError()), SEND_TIMEOUT_MS);
  });
  try {
    const space = await telegram(app).space.get(chatId);
    const sent = await Promise.race([space.send(custom(message)), timeout]);
    if (!sent) throw new Error("Photon returned no message");
    return { messageId: sent.id };
  } finally {
    clearTimeout(timer);
    await app.stop();
  }
}
