"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { classifySendError } from "./lib/sendErrors";
import { sendTelegram } from "./lib/sendTelegram";

export const send = internalAction({
  args: { id: v.id("outbox") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const job = await ctx.runMutation(internal.outbox.claim, { id });
    if (!job) return null;
    try {
      const { method, params, plain } = job.payload;
      try {
        await sendTelegram(job.chatId, { method, params });
      } catch (error) {
        // Formatting must never cost anyone an alert. Send the bare words instead.
        if (!plain || (error as { errorCode?: number }).errorCode !== 400) throw error;
        await sendTelegram(job.chatId, { method, params: plain });
      }
    } catch (error) {
      const failure = classifySendError(error);
      // The kind is safe to log. The chat, text and location are not.
      console.error(`Sending "${job.kind}" failed on try ${job.attempt}: ${failure.error}`);
      await ctx.runMutation(internal.outbox.recordFailure, { id, attempt: job.attempt, ...failure });
      return null;
    }
    await ctx.runMutation(internal.outbox.recordSent, { id, attempt: job.attempt });
    return null;
  },
});
