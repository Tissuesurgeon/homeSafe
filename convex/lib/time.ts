/** Works out arrival times. No AI is involved, and nothing here ever guesses. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function zoneOffset(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const asUtc = Date.UTC(
    get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"),
  );
  return asUtc - Math.floor(at / 1000) * 1000;
}

/** The next moment, strictly after `now`, when the local clock shows this time. */
export function nextLocalTime(now: number, timeZone: string, hour: number, minute: number): number {
  const local = now + zoneOffset(now, timeZone);
  const midnight = Math.floor(local / DAY) * DAY;
  for (let day = 0; day <= 2; day++) {
    const wall = midnight + day * DAY + hour * HOUR + minute * MINUTE;
    const at = wall - zoneOffset(wall - zoneOffset(now, timeZone), timeZone);
    if (at > now) return at;
  }
  throw new Error("No matching local time found");
}

export function formatTime(at: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone, hour: "numeric", minute: "2-digit", hour12: true,
  })
    .format(new Date(at))
    .replace(/\s?([AP])M$/i, (_m, half: string) => ` ${half.toLowerCase()}m`);
}

/** The zone's proper name if it is real, or null. Fixed offsets are refused: they miss clock changes. */
export function cleanZone(input: string): string | null {
  if (!/^(UTC|GMT|[A-Za-z]+(\/[A-Za-z0-9_+-]+){1,2})$/i.test(input) || input.length > 64) return null;
  if (/^etc\/.*\d/i.test(input)) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: input }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

const REGIONS = ["Europe", "America", "Asia", "Africa", "Australia", "Pacific", "Atlantic", "Indian"];

/** Understands "Europe/London", "london" and "New York". */
export function findZone(text: string): string | null {
  const input = text.trim().replace(/\s+/g, "_");
  const city = OLD_NAMES_BY_NEW[input.toLowerCase()] ?? input;
  return cleanZone(input) ?? REGIONS.map((r) => cleanZone(`${r}/${city}`)).find(Boolean) ?? null;
}

// Some systems still report a city by its former name.
const NEW_NAMES: Record<string, string> = {
  Calcutta: "Kolkata", Saigon: "Ho Chi Minh City", Kiev: "Kyiv", Rangoon: "Yangon", Katmandu: "Kathmandu",
  Godthab: "Nuuk", Faeroe: "Faroe",
};
const OLD_NAMES_BY_NEW: Record<string, string> = Object.fromEntries(
  Object.entries(NEW_NAMES).map(([old, name]) => [name.toLowerCase().replaceAll(" ", "_"), old]),
);

/** "London time", for "Europe/London". */
export function zoneName(timeZone: string): string {
  if (/^(Etc\/)?(UTC|GMT|UCT|Universal|Zulu|Greenwich)$/i.test(timeZone)) return "UTC";
  const city = timeZone.split("/").at(-1)!;
  return `${NEW_NAMES[city] ?? city.replaceAll("_", " ")} time`;
}

export function formatAge(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / MINUTE);
  if (minutes < 1) return "less than a minute ago";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"} ago`;
}

const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  thirty: 30, forty: 40, "forty-five": 45, "forty five": 45, fifty: 50, sixty: 60,
};
const WORDS = Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join("|");

const DURATION = new RegExp(
  String.raw`\b(?:in|within|about|after|give me|takes?|need|another)\s+(?:me\s+)?(?:about\s+|around\s+|like\s+|the next\s+|another\s+)?(half an|an?|\d+(?:\.\d+)?|${WORDS})\s*(hours?|hrs?|h|minutes?|mins?|m)\b(\s+and\s+a\s+half)?(?:\s+(?:and\s+)?(\d+|${WORDS})\s*(?:minutes?|mins?|m)\b)?`,
  "i",
);
// Minutes as people say them: "ten thirty", "nine oh five", "nine forty-five".
const SPOKEN_MINUTES: Record<string, number> = {
  "oh five": 5, "o five": 5, ten: 10, fifteen: 15, twenty: 20, "twenty five": 25, thirty: 30,
  "thirty five": 35, forty: 40, "forty five": 45, fifty: 50, "fifty five": 55,
};
const MINUTE_WORDS = Object.keys(SPOKEN_MINUTES)
  .sort((a, b) => b.length - a.length).map((w) => w.replace(" ", "[ -]")).join("|");

const CLOCK = new RegExp(
  String.raw`(?:\b(by|at|around|before|about|for|till|until|like)\s+(?:about\s+|around\s+|like\s+)?)?(?<![\d:.])\b(?:(half past|quarter past|quarter to)\s+)?(\d{1,2}|${WORDS})(?:(?:[:.]|\s+(?=\d{2}\b))(\d{2})|\s+(${MINUTE_WORDS})\b)?(?!\s*(?:minutes?|mins?|hours?|hrs?)\b)(?![\d:])(?:\s*(a\.?m\b\.?|p\.?m\b\.?|o'?clock\b))?`,
  "gi",
);

const EITHER_OR = new RegExp(String.raw`\bor\s+(?:maybe\s+|by\s+|at\s+|around\s+|even\s+)?(?:\d{1,2}|${WORDS})\b`, "i");

const toNumber = (text: string) => NUMBERS[text.toLowerCase()] ?? Number(text);

/** Finds an arrival time in free text, or null if it is missing or unclear. */
export function parseArrival(text: string, now: number, timeZone: string): number | null {
  const input = text.replace(/[’‘]/g, "'");
  // "By 9 tomorrow" is not "the next 9 o'clock". Ask rather than guess.
  if (/\b(tomorrow|yesterday|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(input)) return null;

  // "By 9 or 10" is two answers.
  if (EITHER_OR.test(input)) return null;

  const duration = DURATION.exec(input);
  if (duration) {
    const [, amount, unit, andHalf, extra] = duration;
    const isHours = unit.toLowerCase().startsWith("h");
    const value = /^half an$/i.test(amount) ? 0.5 : /^an?$/i.test(amount) ? 1 : toNumber(amount);
    const total =
      (value + (andHalf ? 0.5 : 0)) * (isHours ? HOUR : MINUTE) +
      (extra && isHours ? toNumber(extra) * MINUTE : 0);
    return total >= MINUTE && total <= DAY ? now + Math.round(total) : null;
  }

  if (/\b(?:by|at|before|around)\s+(?:mid)?(?:night|noon)\b/i.test(input)) {
    if (/\bmidnight\b/i.test(input)) return nextLocalTime(now, timeZone, 0, 0);
    if (/\bnoon\b/i.test(input)) return nextLocalTime(now, timeZone, 12, 0);
  }

  const partOfDay = /\bmorning\b/i.test(input)
    ? "am"
    : /\b(tonight|evening|afternoon)\b/i.test(input)
      ? "pm"
      : null;

  const found = new Set<number>();
  for (const match of input.matchAll(CLOCK)) {
    const [, preposition, fraction, hourText, minuteText, minuteWords, suffix] = match;
    // A bare number could be anything: a house, a bus, a price.
    if (!preposition && !fraction && !suffix && !/^\d{1,2}:\d{2}$/.test(match[0].trim())) continue;
    let hour = toNumber(hourText);
    let minute = minuteWords
      ? SPOKEN_MINUTES[minuteWords.toLowerCase().replace("-", " ")]
      : Number(minuteText ?? 0);
    if (hour > 23 || minute > 59) continue;
    const explicit = suffix && !/clock/i.test(suffix)
      ? (suffix.toLowerCase().startsWith("a") ? "am" : "pm")
      : null;
    if (explicit && (hour < 1 || hour > 12)) continue;
    if (/half past/i.test(fraction ?? "")) minute = 30;
    if (/quarter past/i.test(fraction ?? "")) minute = 15;
    if (/quarter to/i.test(fraction ?? "")) {
      minute = 45;
      hour = hour === 1 ? 12 : hour - 1;
    }
    const half = explicit ?? (hour >= 1 && hour <= 12 ? partOfDay : null);
    if (half) {
      found.add(nextLocalTime(now, timeZone, (hour % 12) + (half === "pm" ? 12 : 0), minute));
    } else if (hour >= 1 && hour <= 12) {
      // "By 9" means the next 9 o'clock, morning or evening.
      found.add(Math.min(
        nextLocalTime(now, timeZone, hour % 12, minute),
        nextLocalTime(now, timeZone, (hour % 12) + 12, minute),
      ));
    } else {
      found.add(nextLocalTime(now, timeZone, hour, minute));
    }
  }
  // Two different times ("leaving at 7, home by 9"): prefer the one tied to arriving.
  if (found.size === 1) return [...found][0];
  if (found.size > 1) {
    const arrival = /\b(?:home|there|arrive|arriving|reach|back)\b[^,.;]*?\b(?:by|at|around|before)\s.*$/i.exec(input);
    if (arrival && arrival[0].length < input.length) return parseArrival(arrival[0], now, timeZone);
  }
  return null;
}
