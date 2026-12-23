# Hackathon log

- **Project:** HomeSafe
- **Event:** Build Break
- **What it does:** A Telegram bot that alerts someone you trust if you don't confirm you got home.
- **Live app:** https://bold-otter-71.convex.site
- **Repo:** https://github.com/Tissuesurgeon/homeSafe
- **Frontend:** Convex static hosting
- **Convex deployment:** bold-otter-71 (production)
- **Components:** @convex-dev/static-hosting, @convex-dev/rate-limiter
- **Partner stack:** convex, photon, assemblyai
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP actions, crons, scheduled functions
- **Auth:** none
- **AI models:** assemblyai-stt-3-7, gemma-4-31b (through AssemblyAI LLM Gateway)
- **Started:** 2026-12-22T19:18:02Z
- **Last updated:** 2026-12-22T23:15:58Z

## Partner evidence

- **Convex:** schema, trip rules, webhook, timers, sweep and outbox (`convex/schema.ts`, `convex/trips.ts`, `convex/http.ts`, `convex/timers.ts`, `convex/crons.ts`, `convex/outbox.ts`)
- **Photon:** sends every bot message through `spectrum-ts` in direct mode (`convex/lib/sendTelegram.ts`, `convex/outboxNode.ts`)
- **AssemblyAI:** transcribes voice notes, and reads the trip details through its LLM Gateway (`convex/lib/transcribe.ts`, `convex/lib/extractTrip.ts`, `convex/voice.ts`)

## Log

### 2026-12-22 - first build, released to production
Proved the riskiest assumption first: a message with two buttons sent through
Photon from a Convex Node action, and the tap received at our own Convex webhook
(`convex/lib/sendTelegram.ts`, `convex/http.ts`). Then built the core trip:
contact invites with consent, typed trips, check-in, nudge, alert, repeat alerts,
acknowledgement and all-clear, with one function making every status change
(`convex/trips.ts`). Versioned timers and a one-minute sweep recover missed work
(`convex/timers.ts`), and an outbox retries failed messages (`convex/outbox.ts`).
Voice notes now become trips: AssemblyAI transcribes, a model copies out the
details, and plain code works out the time (`convex/voice.ts`, `convex/drafts.ts`,
`convex/lib/time.ts`). The transcript is deleted from AssemblyAI after use. If the
model fails, a plain parser takes over. If nothing usable was said, the bot asks
for text. Then built the website: a landing page, a live trip page and a two-phone demo
(`src/`). The demo runs the real trip rules on a faster clock, shows the bot's own
wording, and messages nobody (`convex/demo.ts`). The trip page shows no private IDs
(`convex/tripPage.ts`). It closes 24 hours after the trip ends, when the route,
voice note, transcript and location are deleted (`convex/retention.ts`).
Redesigned both the site and the bot around a van with "Text me when you get
home" painted on its back window (`src/Van.tsx`, `art/`). Bot messages now have
headlines, a trip summary, coloured buttons and pictures, and fall back to plain
text if Telegram refuses the formatting (`convex/lib/messages.ts`,
`convex/outboxNode.ts`). Deployed the site and backend to production. The bot now runs on
production too. Added live sound: after a help request, the traveller can let their contact hear
what is happening. One-second pieces travel through Convex mutations and live
queries, are deleted after about a minute, and can't affect the alert
(`convex/live.ts`, `src/audio.ts`, `src/codec.ts`). Measured about 1.7 seconds
behind between two desktop browsers. Added `/privacy`, which shows what is kept and deletes it (`convex/privacy.ts`), a
public privacy page, and the live sound step in the web demo (`src/Privacy.tsx`,
`src/CallScreens.tsx`). Opened it up to the whole
world: each traveller confirms their time zone before their first trip, through a page or
`/timezone` (`convex/zone.ts`, `src/Zone.tsx`), and the site, bot and pictures no longer
assume one country. After a
trip starts, one tap lets the phone share its location while the page is open
(`convex/location.ts`, `src/Location.tsx`, `src/position.ts`). 158 automated tests cover these rules (`tests/`).
The contact is now told when a trip starts, gets more time, is cancelled or ends safely, as well as
when something is wrong (`convex/trips.ts`). Rewrote the README to explain why HomeSafe matters, with pictures from the live demo (`docs/`).
The home page now says what HomeSafe is, when to use it and how to set it up (`src/Landing.tsx`). Convex features:
schema, indexes, queries, mutations, actions, HTTP action, crons, scheduled functions.
