import type { Doc } from "../_generated/dataModel";
import { DEMO_TRIP, timingsFor } from "../config";
import * as messages from "./messages";

export const DEMO_TRAVELLER = "Maya";
export const DEMO_CONTACT = "Sam";
export const DEMO_DETAILS = { from: "the station", to: "Park Street", vehicle: "silver taxi" };

export type DemoEvent = { type: string; at: number; dueAt?: number };
export type DemoTrip = Pick<Doc<"trips">, "shareToken" | "status" | "dueAt" | "graceUntil" | "alertKind" | "alertedAt" | "alertCount">;
/** `voice` is the words of a voice note that arrives with the message. */
export type ChatMessage = messages.Message & { id: string; at: number; voice?: string };

/**
 * Builds the two demo chats from a trip's events, using the bot's real wording.
 * `sharedAt` is when the visitor pretended to share Maya's location.
 */
export function demoChats(demo: DemoTrip, events: DemoEvent[], timeZone: string, sharedAt?: number) {
  const traveller: ChatMessage[] = [];
  const contact: ChatMessage[] = [];
  // No ID is needed: demo buttons are sent with the share token instead.
  const base = {
    ...DEMO_DETAILS, ...demo, _id: "demo", isDemo: true,
    // Stands in for the real link. It goes once the location is on.
    locationToken: sharedAt === undefined ? messages.DEMO_CALL : undefined,
  } as unknown as Doc<"trips">;
  /** The alert as the contact gets it, with the last location if it came first. */
  const alertAt = (trip: Doc<"trips">, at: number) => messages.alert(
    sharedAt !== undefined && sharedAt <= at ? { ...trip, lastLocation: { lat: 0, lng: 0, at: sharedAt } } : trip,
    DEMO_TRAVELLER, timeZone, at, call,
  );
  // As in the real bot, only a help request can share sound.
  const call = demo.alertKind === "help" ? messages.DEMO_CALL : undefined;
  let dueAt = demo.dueAt;
  let alerted = false;
  events.forEach((event, i) => {
    dueAt = event.dueAt ?? dueAt;
    const trip = { ...base, dueAt };
    const add = (to: ChatMessage[], message: messages.Message) =>
      to.push({ ...message, id: `${i}-${to.length}`, at: event.at });
    switch (event.type) {
      case "started":
        add(contact, messages.contactTripStarted(trip, DEMO_TRAVELLER, timeZone, event.at));
        return add(traveller, {
        ...messages.tripRunning(trip, DEMO_CONTACT, timeZone, event.at),
        body: `Your trip has started, and I'm telling ${DEMO_CONTACT}. ${sharedAt === undefined
          ? `Want ${DEMO_CONTACT} to see where you last were if you don't get home? Allow your location.`
          : "Your location is on."}`,
      });
      case "extended":
        add(contact, messages.contactTripExtended(trip, DEMO_TRAVELLER, timeZone, event.at));
        return add(traveller, messages.tripExtended(trip, timeZone, event.at));
      case "checkIn": return add(traveller, messages.checkIn(trip));
      case "nudge": return add(traveller, messages.nudge(trip, DEMO_CONTACT));
      case "missedAlert":
      case "helpAlert":
        alerted = true;
        contact.push({ ...alertAt(trip, event.at), id: `${i}-alert`, at: event.at, voice: messages.EXAMPLE_NOTE });
        return add(traveller, messages.alertDelivered(trip, DEMO_CONTACT, call));
      case "repeatAlert": return add(contact, alertAt(trip, event.at));
      case "acknowledged":
        add(contact, messages.contactOnIt(trip, DEMO_TRAVELLER, call));
        return add(traveller, messages.acknowledged(trip, DEMO_CONTACT, call));
      case "safe":
      case "reached":
        if (!alerted) {
          add(contact, messages.contactTripHome(DEMO_TRAVELLER));
          return add(traveller, messages.safeHome(DEMO_CONTACT));
        }
        add(contact, messages.allClearContact(DEMO_TRAVELLER));
        return add(traveller, messages.allClearUser(DEMO_CONTACT, event.type === "reached"));
    }
  });
  return { traveller, contact };
}

/** How long until the contact is alerted, if the traveller never answers. */
export const demoAlertIn = (trip: DemoTrip, now: number) =>
  trip.status === "active" ? trip.dueAt! + timingsFor({ isDemo: true }).grace - now
    : trip.status === "checking" ? trip.graceUntil! - now : 0;
export const DEMO_LENGTH = DEMO_TRIP + timingsFor({ isDemo: true }).grace;

/** What the contact gets once sound is on. */
export const demoLive = (): messages.Message => messages.liveNow(DEMO_TRAVELLER, messages.DEMO_CALL);

/** What the traveller sees before the demo starts. */
export const demoConfirm = (now: number, tripLength: number) =>
  messages.confirm(
    { ...DEMO_DETAILS, _id: "demo", isDemo: true, dueAt: now + tripLength } as unknown as Doc<"trips">,
    DEMO_CONTACT, "UTC", now,
  );
