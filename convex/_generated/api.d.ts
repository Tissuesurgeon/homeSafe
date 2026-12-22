/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as config from "../config.js";
import type * as contacts from "../contacts.js";
import type * as crons from "../crons.js";
import type * as demo from "../demo.js";
import type * as drafts from "../drafts.js";
import type * as http from "../http.js";
import type * as lib_demoChat from "../lib/demoChat.js";
import type * as lib_extractTrip from "../lib/extractTrip.js";
import type * as lib_messages from "../lib/messages.js";
import type * as lib_parseTrip from "../lib/parseTrip.js";
import type * as lib_safeEqual from "../lib/safeEqual.js";
import type * as lib_sendErrors from "../lib/sendErrors.js";
import type * as lib_sendTelegram from "../lib/sendTelegram.js";
import type * as lib_telegramApi from "../lib/telegramApi.js";
import type * as lib_time from "../lib/time.js";
import type * as lib_token from "../lib/token.js";
import type * as lib_transcribe from "../lib/transcribe.js";
import type * as live from "../live.js";
import type * as location from "../location.js";
import type * as outbox from "../outbox.js";
import type * as outboxNode from "../outboxNode.js";
import type * as people from "../people.js";
import type * as privacy from "../privacy.js";
import type * as retention from "../retention.js";
import type * as setup from "../setup.js";
import type * as telegramCalls from "../telegramCalls.js";
import type * as timers from "../timers.js";
import type * as tripPage from "../tripPage.js";
import type * as trips from "../trips.js";
import type * as updates from "../updates.js";
import type * as voice from "../voice.js";
import type * as voiceCheck from "../voiceCheck.js";
import type * as zone from "../zone.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  config: typeof config;
  contacts: typeof contacts;
  crons: typeof crons;
  demo: typeof demo;
  drafts: typeof drafts;
  http: typeof http;
  "lib/demoChat": typeof lib_demoChat;
  "lib/extractTrip": typeof lib_extractTrip;
  "lib/messages": typeof lib_messages;
  "lib/parseTrip": typeof lib_parseTrip;
  "lib/safeEqual": typeof lib_safeEqual;
  "lib/sendErrors": typeof lib_sendErrors;
  "lib/sendTelegram": typeof lib_sendTelegram;
  "lib/telegramApi": typeof lib_telegramApi;
  "lib/time": typeof lib_time;
  "lib/token": typeof lib_token;
  "lib/transcribe": typeof lib_transcribe;
  live: typeof live;
  location: typeof location;
  outbox: typeof outbox;
  outboxNode: typeof outboxNode;
  people: typeof people;
  privacy: typeof privacy;
  retention: typeof retention;
  setup: typeof setup;
  telegramCalls: typeof telegramCalls;
  timers: typeof timers;
  tripPage: typeof tripPage;
  trips: typeof trips;
  updates: typeof updates;
  voice: typeof voice;
  voiceCheck: typeof voiceCheck;
  zone: typeof zone;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
