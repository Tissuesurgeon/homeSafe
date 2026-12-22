/** Every timing in one place. All values are milliseconds unless noted. */
const SECOND = 1_000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export type Timings = {
  grace: number;
  nudgeAfter: number;
  extension: number;
  repeatAlertEvery: number;
  maxAlerts: number;
};

const NORMAL: Timings = {
  grace: 10 * MINUTE,
  nudgeAfter: 5 * MINUTE,
  extension: 15 * MINUTE,
  repeatAlertEvery: 5 * MINUTE,
  maxAlerts: 3,
};

const DEMO: Timings = {
  grace: 20 * SECOND,
  nudgeAfter: 10 * SECOND,
  extension: 15 * SECOND,
  repeatAlertEvery: 10 * SECOND,
  maxAlerts: 3,
};

export const timingsFor = (trip: { isDemo: boolean }) => (trip.isDemo ? DEMO : NORMAL);

export const DRAFT_EXPIRY = 30 * MINUTE;
export const INVITE_EXPIRY = 7 * DAY;
/** Only a placeholder. Travellers confirm their own zone before their first trip. */
export const DEFAULT_TIME_ZONE = "UTC";

/** Waits before each retry of a failed message. The last one repeats. */
export const RETRY_DELAYS = [5 * SECOND, 15 * SECOND, 45 * SECOND, MINUTE];
/** A message still "sending" after this long is assumed lost and is retried. */
export const SEND_LEASE = MINUTE;
/** Alerts retry until the trip ends. Other messages stop after this many tries. */
export const MAX_ORDINARY_ATTEMPTS = 8;
/** How late a queued message must be before the sweep sends it. */
export const SECOND_LOOK = 10 * SECOND;
/** If a voice note hasn't been read by now, ask the traveller to type. */
export const VOICE_WAIT = 90 * SECOND;
/** Longer notes cost more and rarely describe one trip. */
export const MAX_VOICE_SECONDS = 120;
/** Private details, and the trip page, last this long after a trip ends. */
export const KEEP_AFTER_END = DAY;
/** Demo trips hold nothing private and are deleted completely. */
export const KEEP_DEMO = HOUR;
/** The demo asks after this long, so its alert arrives at 30 seconds. */
export const DEMO_TRIP = 10 * SECOND;
/** Live sound: how long one start lasts, and how long each piece is kept. */
export const LIVE_MAX = 30 * MINUTE;
export const KEEP_SOUND = MINUTE;
/** The contact is buzzed this often, this many times, until they answer. */
export const RING_EVERY = 15 * SECOND;
export const MAX_RINGS = 3;
