import { parseArrival } from "./time";

export type TripDetails = {
  from?: string;
  to?: string;
  vehicle?: string;
  dueAt?: number;
};

const STOP = String.raw`(?=\s*(?:[,.;!?\n]|$)|\s+(?:in|on|by|at|to|from|going|heading|headed|home|and|should|will|i'll|arriving|around|before|now|with|via|driving|taking)\b)`;
const FROM = new RegExp(String.raw`\b(?:leaving|left|from)\s+(?:from\s+)?(.+?)${STOP}`, "i");
const TO = new RegExp(
  String.raw`\b(?:(?:going|heading|headed|travell?ing|driving|walking|way)\s+(?:back\s+)?(?:to\s+)?|to\s+)(?!to\b)(home\b|.+?${STOP})`,
  "i",
);
const VEHICLE = new RegExp(String.raw`\b(?:in|by|on|taking|driving)\s+(?:an?|the|my)\s+(.+?)${STOP}`, "i");
const NOT_VEHICLE = /^(?:half|hour|hr|minute|min|way|few|next|evening|morning|afternoon|night)\b/i;

const clean = (value?: string) => {
  const text = value?.replace(/\s+/g, " ").trim().slice(0, 80);
  return text ? text : undefined;
};

/** Reads a typed trip with plain rules. Anything it can't find is left out. */
export function parseTrip(text: string, now: number, timeZone: string): TripDetails {
  const input = text.replace(/[’‘]/g, "'").slice(0, 1000);
  const vehicle = clean(VEHICLE.exec(input)?.[1]);
  return {
    from: clean(FROM.exec(input)?.[1]),
    to: clean(TO.exec(input)?.[1]),
    vehicle: vehicle && !NOT_VEHICLE.test(vehicle) ? vehicle : undefined,
    dueAt: parseArrival(input, now, timeZone) ?? undefined,
  };
}
