import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { callTelegram } from "./lib/telegramApi";

/** Stops the button loading and removes the buttons. Neither affects the trip. */
export const finishTap = internalAction({
  args: {
    callbackQueryId: v.string(),
    text: v.optional(v.string()),
    clear: v.optional(v.object({ chatId: v.string(), messageId: v.number() })),
  },
  returns: v.null(),
  handler: async (_ctx, { callbackQueryId, text, clear }) => {
    const results = await Promise.allSettled([
      callTelegram("answerCallbackQuery", { callback_query_id: callbackQueryId, text }),
      clear
        ? callTelegram("editMessageReplyMarkup", {
            chat_id: clear.chatId, message_id: clear.messageId, reply_markup: { inline_keyboard: [] },
          })
        : null,
    ]);
    for (const r of results) {
      // A second tap finds the buttons already gone. That's fine.
      if (r.status === "rejected" && !/not modified/i.test(String(r.reason))) {
        console.warn(String(r.reason));
      }
    }
    return null;
  },
});
