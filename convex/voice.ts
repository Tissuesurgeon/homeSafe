"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { readTrip } from "./lib/extractTrip";
import { downloadFile } from "./lib/telegramApi";
import { transcribe } from "./lib/transcribe";

/** Reads a draft's voice note. Whatever goes wrong, the traveller gets a reply. */
export const read = internalAction({
  args: { tripId: v.id("trips"), version: v.number() },
  returns: v.null(),
  handler: async (ctx, { tripId, version }) => {
    const job = await ctx.runQuery(internal.drafts.voiceJob, { tripId, version });
    if (!job) return null;
    let result = null;
    try {
      const apiKey = process.env.ASSEMBLYAI_API_KEY;
      if (!apiKey) throw new Error("ASSEMBLYAI_API_KEY is not set");
      const transcript = await transcribe(await downloadFile(job.fileId), apiKey, job.timeZone);
      if (transcript) {
        result = {
          transcript: transcript.slice(0, 2000),
          ...(await readTrip(transcript, job.sentAt, job.timeZone, apiKey, process.env.EXTRACTION_MODEL)),
        };
      }
    } catch (error) {
      // SDK errors can quote the request, so log only the kind.
      console.error("Reading a voice note failed:", error instanceof Error ? error.name : "unknown");
    }
    await ctx.runMutation(internal.drafts.finishVoice, { tripId, version, result });
    return null;
  },
});
