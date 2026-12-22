"use node";

import { AssemblyAI } from "assemblyai";

const PROMPT = "A short voice note from someone saying where they are leaving, where they are going, what they are travelling in, and when they will be home.";

const RIDES = ["taxi", "Uber", "Bolt", "Lyft", "Grab", "Corolla", "bus", "train", "metro"];

/** Local names help the model where we know them. Sent only to people on that clock. */
const LOCAL_TERMS: Record<string, string[]> = { "Africa/Accra": [
  "Accra", "Osu", "Madina", "Tema", "East Legon", "West Legon", "Legon", "Labadi", "La", "Teshie",
  "Nungua", "Spintex", "Sakumono", "Ashaiman", "Adenta", "Dansoman", "Kaneshie", "Circle", "Lapaz",
  "Achimota", "Dome", "Kwabenya", "Haatso", "Taifa", "Ofankor", "Pokuase", "Amasaman", "Weija",
  "Kasoa", "Mallam", "Odorkor", "Darkuman", "Cantonments", "Airport Residential", "Dzorwulu",
  "Abelemkpe", "Roman Ridge", "Kokomlemle", "Nima", "Mamobi", "Kotobabi", "Tesano", "Abeka",
  "Oyarifa", "Aburi", "Dodowa", "Prampram", "Kumasi", "Kejetia", "Adum", "Bantama", "KNUST",
  "Takoradi", "Cape Coast", "Koforidua", "Tamale", "Ho", "Sunyani", "Winneba",
  "trotro", "Uber", "Bolt", "Yango", "okada", "Corolla", "Vitz", "Elantra", "Picanto", "VIP bus", "STC bus",
] };

/**
 * Turns a voice note into text, then deletes it from AssemblyAI. Returns null
 * if nothing was said clearly enough to use.
 */
export async function transcribe(audio: Uint8Array | string, apiKey: string, timeZone?: string): Promise<string | null> {
  const client = new AssemblyAI({ apiKey });
  const queued = await client.transcripts.submit({
    audio,
    speech_models: ["assemblyai-stt-3-7"],
    // Fixed on purpose: detection can pick the wrong language for a short, noisy clip.
    language_code: "en",
    prompt: PROMPT,
    keyterms_prompt: [...RIDES, ...(LOCAL_TERMS[timeZone ?? ""] ?? []).filter((t) => !RIDES.includes(t))],
    disfluencies: false,
  });
  try {
    const done = await client.transcripts.waitUntilReady(queued.id, {
      pollingInterval: 1_000, pollingTimeout: 45_000,
    });
    if (done.status !== "completed") throw new Error("Transcription did not complete");
    return done.text?.trim() || null;
  } finally {
    await client.transcripts.delete(queued.id).catch(() => {
      console.error("Could not delete a transcript from AssemblyAI");
    });
  }
}
