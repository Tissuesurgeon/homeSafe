"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { detailsFrom, extractWithModel } from "./lib/extractTrip";
import { transcribe } from "./lib/transcribe";

/** Developer checks for a real API key. Nothing in the app calls these. */
export const models = internalAction({
  args: { models: v.array(v.string()), notes: v.array(v.string()), now: v.number(), timeZone: v.string() },
  returns: v.any(),
  handler: async (_ctx, { models, notes, now, timeZone }) => {
    const key = process.env.ASSEMBLYAI_API_KEY!;
    return await Promise.all(models.map(async (model) => ({
      model,
      results: await Promise.all(notes.map(async (note) => {
        const start = performance.now();
        try {
          const fields = await extractWithModel(note, key, model);
          const { dueAt } = detailsFrom(fields, note, now, timeZone);
          return { ...fields, due: dueAt ? new Date(dueAt).toISOString().slice(11, 16) : null, ms: Math.round(performance.now() - start) };
        } catch (error) {
          return { error: String(error), detail: String((error as Error).cause ?? "") };
        }
      })),
    })));
  },
});

export const speech = internalAction({
  args: { url: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (_ctx, { url }) => await transcribe(url, process.env.ASSEMBLYAI_API_KEY!),
});
