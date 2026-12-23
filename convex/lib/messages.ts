import type { Doc } from "../_generated/dataModel";
import { MINUTE, timingsFor } from "../config";
import { formatAge, formatTime, zoneName } from "./time";

/**
 * All bot wording lives here, as parts rather than markup. toParams turns the
 * parts into Telegram's HTML and escapes them. The website draws the same parts.
 */
type Style = "success" | "danger" | "primary";
export type Button = { text: string; style?: Style } & ({ data: string } | { url: string } | { page: string });
/** `page` opens inside Telegram, over the chat. `at` lets Telegram keep an age such as "14 minutes ago" up to date. */
export type Row = { label: string; value: string; href?: string; at?: number };
export type Picture = "welcome" | "started" | "alert" | "safe";
/** Telegram remembers a picture by its address, so a redrawn one needs a new name. */
const PICTURE_FILES: Record<Picture, string> = {
  welcome: "welcome-2", started: "safe-travels", alert: "alert-2", safe: "safe-2",
};
export type Message = {
  title?: string;
  body?: string;
  card?: Row[];
  note?: string;
  buttons?: Button[][];
  picture?: Picture;
};

type Trip = Doc<"trips">;

export const NOT_EMERGENCY =
  "HomeSafe is not an emergency service. It needs Telegram and an internet connection. In an emergency, call your local emergency number.";

/** The public website, or null until it has one. Also runs in the browser. */
const appUrl = () => {
  const base = typeof process === "undefined" ? undefined : process.env.APP_URL;
  return base?.startsWith("https://") ? base.replace(/\/+$/, "") : null;
};

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function rowHtml({ label, value, href, at }: Row) {
  const age = at ? `<tg-time unix="${Math.floor(at / 1000)}" format="r">${escape(value)}</tg-time>` : escape(value);
  return `${escape(label)}: <b>${age}</b>${href ? `\n<a href="${escape(href)}">Open in Maps</a>` : ""}`;
}

const join = (parts: (string | undefined | false)[]) => parts.filter(Boolean).join("\n\n");

export const toHtml = (m: Message) => join([
  m.title && `<b>${escape(m.title)}</b>`,
  m.body && escape(m.body),
  m.card?.length && `<blockquote>${m.card.map(rowHtml).join("\n")}</blockquote>`,
  m.note && `<i>${escape(m.note)}</i>`,
].map((p) => p || undefined));

/** Used if Telegram ever refuses the formatting, so the words still arrive. */
export const toPlain = (m: Message) => join([
  m.title, m.body,
  m.card?.map((r) => `${r.label}: ${r.value}${r.href ? `\n${r.href}` : ""}`).join("\n"),
  m.note,
]);

const keyboard = (m: Message, styled: boolean) =>
  m.buttons?.length
    ? {
        reply_markup: {
          inline_keyboard: m.buttons.map((row) => row.map((b) => ({
            text: b.text,
            ...("url" in b ? { url: b.url }
              : "page" in b ? (styled ? { web_app: { url: b.page } } : { url: b.page })
              : { callback_data: b.data }),
            ...(styled && b.style ? { style: b.style } : {}),
          }))),
        },
      }
    : {};

export function toParams(m: Message): Record<string, unknown> {
  const base = appUrl();
  return {
    text: toHtml(m),
    parse_mode: "HTML",
    // The picture is only a link preview. If it can't load, the words still arrive.
    link_preview_options: m.picture && base
      ? { url: `${base}/cards/${PICTURE_FILES[m.picture]}.jpg`, prefer_large_media: true, show_above_text: true }
      : { is_disabled: true },
    ...keyboard(m, true),
  };
}

export const toPlainParams = (m: Message): Record<string, unknown> => ({
  text: toPlain(m), link_preview_options: { is_disabled: true }, ...keyboard(m, false),
});

/** Demo trips count in seconds, so they say so. */
const checkTime = (trip: Trip, timeZone: string, now: number) =>
  trip.isDemo
    ? `in ${Math.round((trip.dueAt! - now) / 1000)} seconds`
    : `at ${timeThere(trip, trip.dueAt!, timeZone)}`;

/** Names the zone, because the reader may be in another country. */
const timeThere = (trip: Trip, at: number, timeZone: string) =>
  `${formatTime(at, timeZone)}${trip.isDemo ? "" : `, ${zoneName(timeZone)}`}`;

/** When the contact should expect them. */
const homeTime = (trip: Trip, timeZone: string, now: number) =>
  trip.isDemo ? checkTime(trip, timeZone, now) : `by ${timeThere(trip, trip.dueAt!, timeZone)}`;

const duration = (ms: number) =>
  ms < MINUTE ? `${Math.round(ms / 1000)} seconds` : `${Math.round(ms / MINUTE)} minutes`;

const tripButton = (text: string, action: string, trip: Trip, style?: Style): Button => ({
  text, data: `t:${action}:${trip._id}`, ...(style ? { style } : {}),
});
const safeButton = (trip: Trip) => tripButton("I'm safe", "safe", trip, "success");
const runningButtons = (trip: Trip) => [
  [safeButton(trip)],
  [
    tripButton(trip.isDemo ? "15 more seconds" : "15 more minutes", "more", trip),
    tripButton("Send help now", "help", trip, "danger"),
  ],
];
const chooseButton = (text = "Choose my person"): Button[][] => [[{ text, data: "c:choose", style: "primary" }]];

function tripPageButton(trip: Trip): Button[][] {
  const base = trip.isDemo ? "" : appUrl();
  return base === null ? [] : [[{ text: "Open trip page", url: `${base}/t/${trip.shareToken}` }]];
}

/** Stands in for a real link in the demo, where sound is only pretended. */
export const DEMO_CALL = "demo";

/** Real links need the public website. */
function pageButton(text: string, path: string, token: string | undefined, style: Style): Button[][] {
  if (token === DEMO_CALL) return [[{ text, page: path, style }]];
  const base = appUrl();
  return base && token ? [[{ text, page: `${base}/${path}/${token}`, style }]] : [];
}
const allowLocation = (trip: Trip) =>
  pageButton("Allow my location", "location", trip.locationToken, "primary");
const letListen = (contactName: string, micToken?: string) =>
  pageButton(`Let ${contactName} listen`, "live", micToken, "danger");

function tripRows(trip: Trip): Row[] {
  const rows: Row[] = [];
  if (trip.from && trip.to) rows.push({ label: "Trip", value: `${trip.from} to ${trip.to}` });
  else if (trip.to) rows.push({ label: "Going to", value: trip.to });
  else if (trip.from) rows.push({ label: "Leaving", value: trip.from });
  if (trip.vehicle) rows.push({ label: "In", value: trip.vehicle });
  return rows;
}

// Finding a contact

export const welcome = (): Message => ({
  picture: "welcome",
  title: "Text me when you get home.",
  body: "You know how people say that? I'm for the nights you don't. I check that you got home, and if you don't answer, I tell someone you trust.\n\nFirst, choose that person.",
  note: NOT_EMERGENCY,
  buttons: chooseButton(),
});

export const inviteLink = (botUsername: string, token: string): Message => {
  const link = `https://t.me/${botUsername}?start=c_${token}`;
  const note = "Please be my trusted contact on HomeSafe. If I don't confirm I got home, it will message you.";
  return {
    title: "Who would come looking for you?",
    body: `Send them this link. I'll tell you when they agree.\n\n${link}`,
    note: "It works once and expires in 7 days.",
    buttons: [[{
      text: "Send the invite", style: "primary",
      url: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(note)}`,
    }]],
  };
};

export const contactInvite = (ownerName: string, contactId: string): Message => ({
  picture: "welcome",
  title: `${ownerName} wants you to be their trusted contact.`,
  body: "I'll tell you when they start a trip and when they get home. If they don't check in, or they ask for help, I'll alert you.",
  buttons: [[
    { text: "I agree", data: `c:yes:${contactId}`, style: "success" },
    { text: "No thanks", data: `c:no:${contactId}` },
  ]],
});
export const inviteInvalid = (): Message => ({
  body: "That invite has expired or was already used. Ask for a new one.",
});
export const inviteSelf = (): Message => ({
  body: "That's your own invite. Send it to someone you trust instead.",
});
export const contactAgreed = (ownerName: string): Message => ({
  title: `You're now ${ownerName}'s trusted contact.`,
  body: "Thank you. Keep my notifications on. If I message you, it matters.\n\nSend /stop at any time to stop.",
  note: NOT_EMERGENCY,
});
export const contactDeclined = (): Message => ({ body: "No problem. I won't message you about this." });
/** With a token, they still have to set their time zone. */
export const ownerContactAgreed = (contactName: string, zoneToken?: string): Message => {
  const next = zoneToken ? askZone(zoneToken) : newTrip();
  return {
    ...next,
    title: `${contactName} agreed to be your trusted contact.`,
    body: zoneToken ? `One last thing: your time zone. ${next.body}` : `You're ready for your first trip. ${next.body}`,
  };
};
export const ownerContactDeclined = (): Message => ({
  body: "The person you invited said no. Choose someone else when you're ready.",
  buttons: chooseButton(),
});
export const ownerContactLost = (contactName: string, tripOpen: boolean): Message => ({
  title: `${contactName} can no longer get my messages.`,
  body: tripOpen
    ? "I can't alert them about this trip. Please tell someone else where you are, and choose another contact now."
    : "Choose another contact before your next trip.",
  buttons: chooseButton(),
});
export const contactStatusMessage = (contactName: string): Message => ({
  title: `Your trusted contact is ${contactName}.`,
  body: "They stay your contact until someone new agrees.",
  buttons: chooseButton("Choose someone else"),
});
export const stoppedAsContact = (count: number): Message => ({
  body: count ? "Done. You won't get any more alerts." : "You aren't anyone's trusted contact.",
});

// Time zone

export const askZone = (token: string): Message => {
  const buttons = pageButton("Set my time zone", "zone", token, "primary");
  return {
    title: "What time is it where you are?",
    body: `Telegram doesn't tell me, and I need it to check on you at the right time.\n\n${buttons.length ? "Tap below, or send" : "Send"} /timezone and your city, like this: /timezone London`,
    buttons,
  };
};
export const zoneStatus = (timeZone: string, now: number, token: string): Message => ({
  title: `You're on ${zoneName(timeZone)}.`,
  body: `It's ${formatTime(now, timeZone)} there. If you've travelled, set it again, or send /timezone and your city.`,
  buttons: pageButton("Change my time zone", "zone", token, "primary"),
});
export const zoneUnknown = (token: string): Message => ({
  ...askZone(token),
  title: "I don't know that place.",
  body: "Try the biggest city in your time zone, like this: /timezone London",
});
export function zoneSet(timeZone: string, now: number, next: "running" | "noContact" | "draft" | "ready"): Message {
  const title = `You're on ${zoneName(timeZone)}. It's ${formatTime(now, timeZone)}.`;
  if (next === "running") return { title, body: "The trip you have running keeps its check-in time." };
  if (next === "noContact") return { title, body: "Next, choose who I should tell if you don't get home.", buttons: chooseButton() };
  if (next === "draft") return { title };
  return { ...newTrip(), title, body: `Where are you going? ${newTrip().body}` };
}

// Planning a trip

/** Also the voice note on the website and in the demo. */
export const EXAMPLE_NOTE = "Leaving the station in a silver taxi, going to Park Street, home by 9.";

export const newTrip = (): Message => ({
  title: "Where are you going?",
  body: "Tell me where, and when you should be home. Send a voice note or type it, like this:",
  card: [{ label: "You", value: EXAMPLE_NOTE }],
});
export const voiceListening = (): Message => ({ body: "Listening to your voice note..." });
export const voiceNotUnderstood = (): Message => ({
  title: "I couldn't make out your trip.",
  body: "Please type where you're going and when you should be home.",
});
export const voiceTooLong = (): Message => ({
  body: "That voice note is too long for me. Send one under 2 minutes, or type your trip.",
});
export const missingTime = (trip: Trip, timePassed = false): Message => ({
  title: "When should I check on you?",
  body: timePassed ? "That time has passed, so I need a new one." : "Tap one, or type a time.",
  card: tripRows(trip),
  buttons: [[
    tripButton("30 min", "in30", trip),
    tripButton("1 hour", "in60", trip),
    tripButton("2 hours", "in120", trip),
  ]],
});
export function confirm(trip: Trip, contactName: string, timeZone: string, now = Date.now()): Message {
  const { grace } = timingsFor(trip);
  return {
    title: "Have I got this right?",
    card: [
      ...tripRows(trip),
      { label: "I check on you", value: checkTime(trip, timeZone, now) },
      {
        label: `No answer? I alert ${contactName}`,
        value: trip.isDemo ? `${duration(grace)} later` : `at ${formatTime(trip.dueAt! + grace, timeZone)}`,
      },
    ],
    note: `When you start, I'll tell ${contactName} about this trip.`,
    buttons: [
      [tripButton("Start trip", "start", trip, "success")],
      [tripButton("Change", "change", trip), tripButton("Cancel", "cancel", trip)],
    ],
  };
}

// On the way

export const tripRunning = (trip: Trip, contactName: string, timeZone: string, now = Date.now()): Message => ({
  picture: "started",
  title: `Safe travels. I'll check on you ${checkTime(trip, timeZone, now)}.`,
  body: trip.isDemo
    ? "Your trip has started."
    : `Your trip has started, and I'm telling ${contactName}. It keeps counting even if your phone dies.\n\n${allowLocation(trip).length
      ? "Want your contact to see where you last were if you don't get home? Allow your location."
      : "To share where you are, tap the paperclip, then Location, then Share Live Location."}`,
  buttons: [...runningButtons(trip), ...allowLocation(trip)],
});
export const tripExtended = (trip: Trip, timeZone: string, now = Date.now()): Message => ({
  title: `Okay. I'll check on you ${checkTime(trip, timeZone, now)}.`,
  buttons: [...runningButtons(trip), ...allowLocation(trip)],
});
export const tripAlreadyOpen = (trip: Trip, timeZone: string): Message => ({
  title: "You already have a trip running.",
  body: `I'll check on you at ${formatTime(trip.dueAt!, timeZone)}. End it before you start another.`,
  buttons: [...runningButtons(trip), ...allowLocation(trip)],
});
export const checkIn = (trip: Trip): Message => ({ title: "Home safe?", buttons: runningButtons(trip) });
export const nudge = (trip: Trip, contactName: string): Message => {
  const { grace, nudgeAfter } = timingsFor(trip);
  return {
    title: "Still waiting for you.",
    body: `I'll alert ${contactName} in ${duration(grace - nudgeAfter)}.`,
    buttons: runningButtons(trip),
  };
};
/** The name is missing if nobody could be told. */
export const safeHome = (contactName?: string): Message => ({
  picture: "safe", title: "Welcome home.",
  body: `Glad you're safe.${contactName ? ` I'm telling ${contactName} that you're home.` : ""}`,
});
export const tripCancelled = (contactName?: string): Message => ({
  body: `Trip cancelled. I won't check on you.${contactName ? ` I'm telling ${contactName}.` : ""}`,
});

// What the contact hears on a normal trip. None of these needs an answer.

export const contactTripStarted = (trip: Trip, userName: string, timeZone: string, now = Date.now()): Message => ({
  title: `${userName} has started a trip.`,
  body: `${userName} should be home ${homeTime(trip, timeZone, now)}. You don't need to do anything. I'll tell you when ${userName} is home, and I'll alert you if ${userName} doesn't answer me.`,
  card: tripRows(trip),
});
export const contactTripExtended = (trip: Trip, userName: string, timeZone: string, now = Date.now()): Message => ({
  title: `${userName} needs more time.`,
  body: `${userName} should now be home ${homeTime(trip, timeZone, now)}. You don't need to do anything.`,
});
export const contactTripHome = (userName: string): Message => ({
  title: `${userName} is home safe.`, body: "The trip has ended.",
});
export const contactTripCancelled = (userName: string): Message => ({
  title: `${userName} cancelled the trip.`, body: `I'm no longer checking on ${userName}.`,
});
export const noTrip = (): Message => ({ body: "You don't have a trip running. Send /trip to start one." });
export const cannotCancelAlert = (trip: Trip, micToken?: string): Message => ({
  title: "I've already raised an alert for this trip.",
  body: "Tap below when you're safe.",
  buttons: [...letListen("them", micToken), [safeButton(trip)]],
});

// When something is wrong. The first line is what a locked phone shows.

export function alert(trip: Trip, userName: string, timeZone: string, now: number, listenToken?: string): Message {
  const help = trip.alertKind === "help";
  const card = tripRows(trip);
  const sound = pageButton("Listen live", "listen", listenToken, "danger");
  if (help && trip.dueAt) card.push({ label: "Expected home", value: timeThere(trip, trip.dueAt, timeZone) });
  if (trip.lastLocation) {
    const { lat, lng, at } = trip.lastLocation;
    card.push({
      label: "Last location", value: formatAge(now - at), at,
      href: `https://maps.google.com/?q=${lat},${lng}`,
    });
  }
  return {
    picture: "alert",
    title: help
      ? `${userName} asked for help. ${sound.length ? "Listen before you call." : "Please call them now."}`
      : `${userName} hasn't checked in. Please call them now.`,
    body: help
      ? `They tapped the help button at ${timeThere(trip, trip.alertedAt!, timeZone)}.${sound.length
        ? " They can let you hear what's happening, and I'll tell you when the sound starts. A ringing phone could put them at risk.\n\nStill no sound after a minute? Call them, or their local emergency number if you think they're in danger."
        : ""}`
      : `They expected to be home by ${timeThere(trip, trip.dueAt!, timeZone)}. It could be a flat battery.`,
    card,
    buttons: [
      ...sound,
      [tripButton("I'm on it", "ack", trip, "primary")],
      [tripButton("I've reached them", "reached", trip, "success")],
      ...tripPageButton(trip),
    ],
  };
}
export const alerting = (trip: Trip, contactName: string, micToken?: string): Message => ({
  title: `I'm alerting ${contactName} now.`,
  ...(letListen(contactName, micToken).length ? { body: "You can also let them hear what's happening. Your phone stays silent." } : {}),
  buttons: [...letListen(contactName, micToken), [safeButton(trip)]],
});
export const alertDelivered = (trip: Trip, contactName: string, micToken?: string): Message => ({
  title: `I've alerted ${contactName}.`,
  body: "Tap below when you're safe.",
  buttons: [...letListen(contactName, micToken), [safeButton(trip)]],
});
export const alertNotDelivered = (trip: Trip, contactName: string, retrying: boolean): Message => ({
  title: `I haven't been able to reach ${contactName}.`,
  body: `${retrying ? "I'm still trying. " : ""}Please call someone you trust. In an emergency, call your local emergency number.`,
  buttons: [[safeButton(trip)]],
});
export const acknowledged = (trip: Trip, contactName: string, micToken?: string): Message => ({
  title: `${contactName} has seen the alert and is on it.`,
  buttons: [...letListen(contactName, micToken), [safeButton(trip)]],
});
export const contactOnIt = (trip: Trip, userName: string, listenToken?: string): Message => ({
  title: `Thank you. I've told ${userName}.`,
  body: "Tap below once you've reached them.",
  buttons: [
    ...pageButton("Listen live", "listen", listenToken, "danger"),
    [tripButton("I've reached them", "reached", trip, "success")], ...tripPageButton(trip),
  ],
});
export const liveNow = (userName: string, listenToken: string): Message => ({
  title: `${userName} is live. Listen now.`,
  body: "They're letting you hear what's happening around them. They can't hear you.",
  buttons: pageButton(`Answer ${userName}`, "listen", listenToken, "success"),
});
export const allClearContact = (userName: string): Message => ({
  picture: "safe", title: `${userName} is safe.`, body: "Thank you for looking out for them.",
});
export const allClearUser = (contactName: string, reachedByContact: boolean): Message => ({
  picture: "safe",
  ...(reachedByContact
    ? { title: `${contactName} says they've reached you.`, body: "I've closed this trip." }
    : { title: "Welcome home.", body: `Glad you're safe. I've told ${contactName}.` }),
});

// Privacy

export const privacyNothing = (): Message => ({
  title: "I don't keep anything about you.", body: "There's nothing to delete.",
});
export const privacy = (p: {
  name: string; timeZone?: string; contactName?: string; contactFor: string[]; trips: number; withDetails: number;
}): Message => ({
  title: "What I keep about you",
  card: [
    { label: "Your Telegram name", value: p.name },
    { label: "Your Telegram ID", value: "so I can message you" },
    { label: "Your time zone", value: p.timeZone ? zoneName(p.timeZone) : "not set" },
    { label: "Your trusted contact", value: p.contactName ?? "none" },
    { label: "You're the contact for", value: p.contactFor.join(", ") || "nobody" },
    { label: "Trips", value: p.trips > 100 ? "more than 100" : String(p.trips) },
    { label: "Trips that still have details", value: String(p.withDetails) },
  ],
  body: "A trip's route, vehicle, voice note, words and last location are deleted 24 hours after it ends. Its times and how it ended stay until you delete them.",
  buttons: [[{ text: "Delete my data", data: "p:ask", style: "danger" }]],
});
export const privacyConfirm = (): Message => ({
  title: "Delete everything I keep about you?",
  body: "This removes your name, your contact and all your trips. If you're someone's trusted contact, I'll tell them you've stopped. It can't be undone.",
  note: "Messages already in this chat stay in Telegram until you delete the chat.",
  buttons: [
    [{ text: "Yes, delete it all", data: "p:yes", style: "danger" }],
    [{ text: "Keep my data", data: "p:keep" }],
  ],
});
export const privacyTripOpen = (): Message => ({
  title: "You have a trip running.",
  body: "Deleting now would switch off your check-in. Send /safe when you're home, then try /privacy again.",
});
export const privacyDeleted = (): Message => ({
  title: "Your data is deleted.",
  body: "The record that I sent you messages, which holds your chat ID, goes within about a day. Send /start if you ever want to use HomeSafe again.",
});
export const contactReleased = (ownerName: string): Message => ({
  title: `You're no longer ${ownerName}'s trusted contact.`,
  body: "They deleted their HomeSafe data. I won't message you about them again.",
});

export const help = (): Message => ({
  title: "What I can do",
  body: "/trip  Start a trip\n/safe  Say you're home\n/cancel  Cancel your trip\n/contact  Add or change your trusted contact\n/timezone  Set your time zone\n/stop  Stop being someone's contact\n/privacy  See or delete what I keep about you",
  note: NOT_EMERGENCY,
});
