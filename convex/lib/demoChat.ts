import type { Doc } from "../_generated/dataModel";
import * as messages from "./messages";

export const DEMO_TRAVELLER = "Ama";
export const DEMO_CONTACT = "Kofi";
export const DEMO_DETAILS = { from: "Osu", to: "Madina", vehicle: "blue Corolla" };

export type DemoEvent = { type: string; at: number; dueAt?: number };
export type DemoTrip = Pick<Doc<"trips">, "shareToken" | "status" | "dueAt" | "graceUntil" | "alertKind" | "alertedAt" | "alertCount">;
export type ChatMessage = messages.Message & { id: string; at: number };

/** Builds the two demo chats from a trip's events, using the bot's real wording. */
export function demoChats(demo: DemoTrip, events: DemoEvent[], timeZone: string) {
  const traveller: ChatMessage[] = [];
  const contact: ChatMessage[] = [];
  // No ID is needed: demo buttons are sent with the share token instead.
  const base = { ...DEMO_DETAILS, ...demo, _id: "demo", isDemo: true } as unknown as Doc<"trips">;
  let dueAt = demo.dueAt;
  let alerted = false;
  events.forEach((event, i) => {
    dueAt = event.dueAt ?? dueAt;
    const trip = { ...base, dueAt };
    const add = (to: ChatMessage[], message: messages.Message) =>
      to.push({ ...message, id: `${i}-${to.length}`, at: event.at });
    switch (event.type) {
      case "started": return add(traveller, messages.tripRunning(trip, timeZone, event.at));
      case "extended": return add(traveller, messages.tripExtended(trip, timeZone, event.at));
      case "checkIn": return add(traveller, messages.checkIn(trip));
      case "nudge": return add(traveller, messages.nudge(trip, DEMO_CONTACT));
      case "missedAlert":
      case "helpAlert":
        alerted = true;
        add(contact, messages.alert(trip, DEMO_TRAVELLER, timeZone, event.at));
        return add(traveller, messages.alertDelivered(trip, DEMO_CONTACT));
      case "repeatAlert": return add(contact, messages.alert(trip, DEMO_TRAVELLER, timeZone, event.at));
      case "acknowledged":
        add(contact, messages.contactOnIt(trip, DEMO_TRAVELLER));
        return add(traveller, messages.acknowledged(trip, DEMO_CONTACT));
      case "safe":
      case "reached":
        if (!alerted) return add(traveller, messages.safeQuiet());
        add(contact, messages.allClearContact(DEMO_TRAVELLER));
        return add(traveller, messages.allClearUser(DEMO_CONTACT, event.type === "reached"));
    }
  });
  return { traveller, contact };
}

/** What the traveller sees before the demo starts. */
export const demoConfirm = (now: number, tripLength: number) =>
  messages.confirm(
    { ...DEMO_DETAILS, _id: "demo", isDemo: true, dueAt: now + tripLength } as unknown as Doc<"trips">,
    DEMO_CONTACT, "UTC", now,
  );
