# HomeSafe: build plan

HomeSafe is a Telegram bot that alerts someone you trust if you don't confirm you got home.

You send a voice note such as "Leaving the station in a silver taxi, going to Park Street, home by 9." At 9:00 pm the bot asks "Home safe?" If you don't answer within 10 minutes, it sends your trusted contact the trip details, your voice note and your last shared location.

## Instructions for Claude Code

- Read this whole file before writing code. The hackathon rules below are requirements.
- Install the Build Break skill first, then update `hackathon.md` with it at the end of every phase.
- Work through the phases in order. Finish each phase's "Done when" check before starting the next.
- **Start with Phase 0.** It tests an assumption that has not been proven.
- Check current official docs before using Convex, Photon, Telegram or AssemblyAI APIs. Don't guess method names.
- Timers, trip status and alerts must never depend on an AI call.
- Keep secrets in Convex environment variables. Never commit them or print them in logs.
- Don't commit, push or deploy unless asked.
- If a decision here proves wrong, explain why and propose a change before building around it.

## Hackathon rules (must follow)

Event: Build Break, https://buildbreak.sh. Checked against the site's FAQ and the event's skill files on 22 December 2026. Check the site again before submitting.

**These are requirements. If any other part of this plan conflicts with them, these win.**

| Rule | How HomeSafe follows it |
|---|---|
| The app must be new, started on or after 14 December 2026 | Start from an empty repo. Don't copy code from an older project. No commit may be dated before 14 December |
| Use Convex and at least one partner | Convex runs the app. Target partners are Photon, AssemblyAI and Sentry |
| Partner use must be real | Each partner is called from checked-in source code. A dependency or README mention alone doesn't count |
| Public GitHub repo | Make it public before submitting, after checking for secrets |
| Live URL | The deployed web page and demo |
| Solo, or a team of two at most | Follow the FAQ. The FAQ and the event's GitHub README both say two |
| One submission per person or team per week | Submit once, then edit that submission until the week closes |
| Entrants must be 18 or older, and not employees of Convex or a partner, or their immediate family | The builder confirms this before entering |
| Some places are excluded, including Quebec, Russia and OFAC-listed countries | The builder confirms this before entering |

**Deadlines, Ghana time**

- Week 2: Monday 28 December 2026, 7:59 am
- Week 3: Monday 4 January 2027, 7:59 am
- Week 4: Monday 11 January 2027, 7:59 am
- Final: Saturday 16 January 2027, 1:00 am
- Winners announced: 22 January 2027

The same app can be entered again in a later week. A weekly winner can still win the Grand Prize, but can't win another weekly prize with the same app.

### Partner proof

Judges and their agents check the repo for these. Keep this table true as the code changes.

| Partner | ID | Proof needed in the code |
|---|---|---|
| Convex | `convex` | Schema, queries, mutations, actions, HTTP actions, crons and scheduled functions in `convex/` |
| Photon | `photon` | `spectrum-ts` imported and used in `convex/lib/sendTelegram.ts` |
| AssemblyAI | `assemblyai` | The `assemblyai` package imported and called in `convex/voice.ts` |
| Sentry | `sentry` | An `@sentry/*` package set up and capturing errors in the web app or Convex actions |

Claim only what the code proves. If Phase 0 fails and Photon isn't used, remove it from the log, README and submission form.

### Build log

- Install the event's skill in `.claude/skills/buildbreak/`, with its two reference files:
  - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/SKILL.md
  - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/references/log-format.md
  - https://raw.githubusercontent.com/waynesutton/buildbreak/main/skills/buildbreak/references/partners.md
- Run `/buildbreak start` once there is real code, `/buildbreak` at the end of each phase, and `/buildbreak check` before submitting.
- Keep `hackathon.md` in the project root. Its Event field must say `Build Break`.
- The event recommends committing the log but doesn't require it. We will commit it.
- The log is public. Never include keys, email addresses, phone numbers, exact coordinates, chat IDs, or real users' names and trips.

## Scope

**Week 2 version**
- One trusted contact per user, added by invite link
- Trips started by text or voice note
- Check-in, nudge, alert, acknowledgement and all-clear
- "I'm safe", "15 more minutes" and "Send help now" buttons
- Live trip page and a web demo that needs no Telegram account
- Optional live location

**Not in this version:** several contacts, saved routes, a Mini App, WhatsApp, and a secret word for someone forced to tap "I'm safe".

## Stack

| Part | Choice | Job |
|---|---|---|
| Backend | Convex, TypeScript | Database, webhook, trip rules, timers, outbox |
| Chat | Telegram Bot API | Incoming updates and voice file downloads |
| Sending | Photon (`spectrum-ts` pinned at 12.18.0, Stable docs), direct mode | Outgoing messages and buttons |
| Speech | AssemblyAI | Voice note to text |
| Extraction | AssemblyAI LLM Gateway with structured output, and a plain-code parser as fallback | Text to trip details |
| Hosting | `@convex-dev/static-hosting` | Serves the web pages. App HTTP routes live under `/api`, so the webhook is `/api/telegram` |
| Web | React, Vite, TypeScript | Landing page, live trip page, judge demo |
| Errors | Sentry | Failed sends and unexpected errors |

## Architecture

```mermaid
flowchart LR
  TG[Telegram] -->|updates| WH[Webhook inbox]
  subgraph Convex
    WH --> TR[Trip rules]
    TR <--> TM[Timers and sweep]
    TR --> OB[Outbox]
  end
  WH -.->|before a trip starts| AI[AssemblyAI and model]
  AI -.-> TR
  OB --> PH[Photon]
  PH -->|messages and buttons| TG
  TR --> WEB[Live trip page and demo]
  OB --> SE[Sentry]
```

### Why Telegram sends updates straight to Convex

A Telegram bot can have only one webhook. Photon's Telegram docs don't mention button taps or live location, and HomeSafe needs both. Convex therefore owns the webhook, and Photon is used only for sending.

Don't configure Photon's cloud mode for this bot. According to its docs, that registers Photon's own webhook, which would replace ours. Never set `SPECTRUM_PROJECT_ID` or `SPECTRUM_PROJECT_SECRET`: Photon reads them automatically and would switch to cloud mode.

Photon sends messages only. Calls that don't return a message (`answerCallbackQuery`, `editMessageReplyMarkup`, `getFile`, `setWebhook`) use `fetch` in `convex/lib/telegramApi.ts`.

### Webhook rules

- Verify the `X-Telegram-Bot-Api-Secret-Token` header. Reject the request if it's wrong.
- Request these update types: `message`, `edited_message`, `callback_query`, `my_chat_member`.
- Save `update_id` and schedule the work in one mutation, then return 200 quickly.
- If the `update_id` already exists, return 200 and do nothing.
- Answer every `callback_query` so the button stops loading.
- Live location changes arrive as `edited_message`.
- `my_chat_member` shows when someone blocks or unblocks the bot.

## Trip logic

Default timings, kept together in one config file:

| Setting | Normal | Demo |
|---|---|---|
| Grace period | 10 minutes | 20 seconds |
| Nudge | 5 minutes into grace | 10 seconds into grace |
| Extension | 15 minutes | 15 seconds |
| Repeat alert if not acknowledged | Every 5 minutes, 3 alerts in total | Every 10 seconds, 3 alerts in total |
| Draft expiry | 30 minutes | Not used |

Statuses: `draft`, `active`, `checking`, `alerted`, `safe`, `cancelled`.

| Status now | Event | Next status | Effect |
|---|---|---|---|
| draft | User taps Start trip | active | Check the contact is reachable, then schedule the check-in |
| draft | 30 minutes pass, or user cancels | cancelled | Clear the draft |
| active | Arrival time comes | checking | Ask "Home safe?", schedule the nudge and alert |
| active, checking | 15 more minutes | active | `dueAt = max(now, dueAt) + 15 minutes`, reschedule |
| active, checking | I'm safe | safe | Cancel timers. Contact hears nothing |
| active, checking | Cancel trip | cancelled | Cancel timers |
| checking | Nudge time | checking | Send the nudge |
| checking | Grace period ends | alerted | Alert the contact, tell the user |
| active, checking | Send help now | alerted | Alert immediately, with no confirmation step |
| alerted | Contact taps I'm on it | alerted | Set `acknowledgedAt`, stop repeats, tell the user |
| alerted | No acknowledgement | alerted | Repeat the alert, up to the limit |
| alerted | User taps safe, or contact has reached them | safe | Send the all-clear to both people |

Rules that must always hold:

1. **One path for changes.** All status changes go through one internal mutation, such as `trips.transition`.
2. **Versioned timers.** Increase `version` whenever `status` or `dueAt` changes. Each timer carries the version it was made for and exits if the version no longer matches. Nudges and acknowledgements don't change the version.
3. **Atomic alerts.** Changing a trip to `alerted` and adding the alert to the outbox happen in the same mutation.
4. **Safe after alert.** If "I'm safe" arrives just after an alert, send the all-clear.
5. **Sweep.** A cron runs every minute. It finds overdue trips and unsent messages, and uses the same mutations as the timers.
6. **One open trip per user.** If they start another, offer to change the current one.
7. **Permission checks.** Only the traveller can use traveller buttons, and only that trip's contact can use contact buttons. Check the Telegram user ID, not just the button data.

## From voice note to trip

1. Get the voice file from Telegram and send it to AssemblyAI.
2. Ask the model for structured output only: `from`, `to`, `vehicle`, `arrivalPhrase`. A missing detail is an empty string, because some gateway models reject nullable fields. The default model is `gemma-4-31b`, the only one with structured output that this account can use without paying.
3. Code calculates the actual time. "By 9" means the next 9 o'clock, morning or evening, in the user's time zone. Each traveller confirms their zone before their first trip, so there is no assumed zone.
4. If the time is missing or unclear, show 30 min, 1 hour and 2 hours.
5. If transcription fails, ask the user to type the trip. If the model fails, use the plain-code parser.
6. Always show the confirm screen. The timer starts only after Start trip is tapped.

Delete the transcript from AssemblyAI as soon as it has been read. Treat the transcript as data. Nothing said in it can change trip rules, contacts or timers.

## Bot screens

Send at most three buttons per message. Remove the buttons after a tap. Typing "safe" must work the same as the button.

The wording below is the original draft. The current wording, layout and button colours are in `convex/lib/messages.ts`.

| Screen | Message | Buttons |
|---|---|---|
| Welcome | I check that you got home. If you don't answer, I tell someone you trust. First, choose that person. | Choose my person |
| Contact invite | {name} wants you to be their trusted contact. I'll tell you when they start a trip and when they get home. If they don't check in, or they ask for help, I'll alert you. | I agree, No thanks |
| New trip | Where are you going, and when should you be home? Send a voice note or type it. | None |
| Missing time | When should I check on you? | 30 min, 1 hour, 2 hours |
| Confirm | {from} to {to}, {vehicle}. I'll check on you at {due}. If you don't answer by {grace}, I'll alert {contact}. | Start trip, Change, Cancel |
| Contact, trip news | {name} has started a trip / needs more time / is home safe / cancelled the trip. Sent when each happens. Changed on 23 December at the builder's request: the contact used to hear only about alerts. | None |
| Trip running | Trip started. I'll check on you at {due}. | I'm safe, 15 more minutes, Send help now |
| Check-in | Home safe? | I'm safe, 15 more minutes, Send help now |
| Nudge | Still waiting for you. I'll alert {contact} in 5 minutes. | I'm safe, 15 more minutes, Send help now |
| Missed alert | {name} hasn't checked in. They expected to be home by {due}. It could be a flat battery, but please call them now. | I'm on it, I've reached them, Open trip page |
| Help alert | {name} asked for help at {time}. Please call them now. | I'm on it, I've reached them, Open trip page |
| User, after alert | I've alerted {contact}. Tap below when you're safe. | I'm safe |
| All-clear | {name} is safe. Thank you for looking out for them. | None |

Both alerts also include the route, vehicle, expected time, voice note, and last location with its age. Leave out any detail that is missing.

"I've alerted {contact}" may be sent only after Telegram accepts the alert. Until then, say "I'm alerting {contact} now."

**Commands**

| Command | Action |
|---|---|
| `/start` | Welcome, or accept an invite link |
| `/trip` | Start a trip |
| `/safe` | End the current trip as safe |
| `/cancel` | Cancel the current trip |
| `/contact` | Add or change the trusted contact |
| `/privacy` | View or delete stored data |
| `/stop` | Stop receiving alerts as a contact |

**Contact invites:** Telegram bots can't message a stranger first. The user forwards `https://t.me/<bot_username>?start=c_<token>`. The contact opens it, taps Start and agrees. Tokens are random, work once and expire after 7 days. No trip can start until the contact is active.

**Location:** After a trip starts, the bot offers "Allow my location". It opens `/location/:locationToken`, which asks the phone for permission and sends one point every 15 seconds while the page is open. Telegram's live location still works, and is the way to get updates with the phone locked. The newest point wins. Location is optional and never affects a trip's status or timers.

## Data model

| Table | Fields | Indexes |
|---|---|---|
| `users` | `telegramUserId`, `chatId`, `name`, `timeZone` | `telegramUserId` |
| `contacts` | `ownerId`, `telegramUserId?`, `chatId?`, `name?`, `status`, `inviteToken?`, `inviteExpiresAt?` | `ownerId`, `telegramUserId`, `inviteToken` |
| `trips` | `userId?`, `contactId?`, `status`, `version`, `from?`, `to?`, `vehicle?`, `dueAt?`, `graceUntil?`, `extensions`, `nudgedAt?`, `alertCount`, `nextAlertAt?`, `acknowledgedAt?`, `endedAt?`, `voiceFileId?`, `voiceSentAt?`, `transcript?`, `lastLocation?`, `shareToken`, `isDemo` | `userId + status`, `status + dueAt`, `status + graceUntil`, `status + nextAlertAt`, `shareToken` |
| `updates` | `updateId`, `receivedAt`, `payload?` | `updateId` |
| `outbox` | `key`, `tripId?`, `chatId`, `kind`, `payload`, `status`, `attempts`, `nextTryAt`, `lastError?` | `key`, `status + nextTryAt` |
| `events` | `tripId`, `type`, `at` | `tripId + at` |

- There is no `jobs` table. A timer whose `version` is out of date does nothing, so cancelling timers would only tidy up.
- Only row IDs are passed to scheduled functions, because Convex keeps their arguments for 7 days. An update's payload is cleared once handled, and an outbox payload once sent.
- Contact status: `invited`, `active`, `stopped`, `blocked`.
- Outbox status: `pending`, `sending`, `sent`, `failed`.
- `lastLocation`: `lat`, `lng`, `at`.

## Sending messages

- Mutations add messages to the outbox. An action sends them and records the result.
- `key` stops the same message being queued twice, for example `{tripId}:{version}:alert:1`.
- Retry after 5, 15 and 45 seconds, then every minute. Respect Telegram's `retry_after` value.
- Return messages stuck in `sending` for over a minute to `pending`.
- If a send times out, its result is unknown. Retry alerts anyway: a duplicate alert is better than a missing one.
- If Telegram says the bot is blocked, stop retrying and mark that contact `blocked`.
- Put all sending behind one function, `sendTelegram()`, so Photon can be swapped for direct Telegram calls.

## Web pages

| Route | Purpose |
|---|---|
| `/` | What HomeSafe does, link to the bot, link to the demo |
| `/t/:shareToken` | Live status, countdown, trip details, last location and its age |
| `/demo` | Two phones side by side running a 30-second trip |

- The trip page is read-only. Use a long random token and tell search engines not to index it.
- Its public query returns only what the page shows. Never return chat IDs, Telegram IDs or the internal trip ID.
- The link stops working 24 hours after the trip ends.
- The demo uses the real trip rules with `isDemo: true`. It never adds outbox messages; its phones render from `events`. Limit how many demo trips can be created.
- Design: brick red `#a33a22`, light sky blue `#cfeafa`, white, and Rubik as the font. It must work on a 360px-wide phone.

## Failure handling

| Problem | Response |
|---|---|
| User's phone dies | The alert still goes out, because the timer runs in Convex |
| Contact is blocked when a trip starts | Refuse the trip and ask for another contact |
| Contact blocks or stops the bot during a trip | Tell the user immediately |
| Alert fails to send | Retry, tell the user the contact has not been reached, log to Sentry |
| Voice note can't be understood | Ask the user to type it. Never guess a time |
| Location is old | Show "last updated 14 minutes ago", never "current location" |

## Privacy and safety

- Store only the latest location point, never the route.
- Delete the location, voice file reference and transcript 24 hours after a trip ends.
- The contact sees trip details only if an alert goes out.
- Tell users that AssemblyAI transcribes voice notes. Its free plan has no opt-out from using submitted data to improve its models, so upgrade and opt out before real users join.
- Don't send names, locations or transcripts to Sentry.
- State in the bot and on the website: "HomeSafe is not an emergency service. It needs Telegram and an internet connection. In an emergency, call your local emergency number."

## Environment variables

Set these in Convex:

```
TELEGRAM_BOT_TOKEN
TELEGRAM_WEBHOOK_SECRET
TELEGRAM_BOT_USERNAME
ASSEMBLYAI_API_KEY
EXTRACTION_MODEL
SENTRY_DSN
APP_URL
```

Photon reads its Telegram token from `SPECTRUM_TELEGRAM_BOT_TOKEN`, or it can be passed in code. Pass `TELEGRAM_BOT_TOKEN` in code so there is only one copy.

## Suggested structure

```
HomeSafe/
  plan.md
  hackathon.md
  README.md
  convex/
    schema.ts
    config.ts          timings
    http.ts            Telegram webhook
    updates.ts         duplicate check and routing
    trips.ts           transition mutation, queries
    timers.ts          scheduled handlers
    crons.ts           sweep and data deletion
    outbox.ts          queue and retries
    outboxNode.ts      Node action that sends
    contacts.ts        invites
    drafts.ts          trips before they start
    voice.ts           Node action: transcription and extraction
    demo.ts
    lib/sendTelegram.ts  Photon
    lib/telegramApi.ts   other Bot API calls
    lib/parseTrip.ts     plain-code trip parser
    lib/messages.ts    all bot wording
    lib/time.ts        arrival time calculation
  src/                 web pages
  tests/
```

## Build phases

### Phase 0: set up and prove Photon
- [ ] Start a new, empty repo and install the Build Break skill
- [ ] Create the Convex app and a Telegram bot with BotFather
- [ ] From a Convex Node action, send a message with two inline buttons using Photon's `custom({ method, params })` content
- [ ] Receive the button tap at the Convex webhook

**Done when:** a tap on a message sent by Photon appears in Convex.
**If it fails after about an hour:** send through the Telegram Bot API directly. AssemblyAI then becomes the required partner, so Phase 2 can't be skipped.

### Phase 1: core trip (Tuesday and Wednesday)
- [ ] Schema, webhook and duplicate check
- [ ] Contact invite and consent
- [ ] Typed trips and confirm screen
- [ ] All trip rules, timers, sweep and outbox

**Done when:** a short trip, ignored on one phone, alerts a second phone, and "I'm safe" then sends the all-clear.

### Phase 2: voice (Thursday)
- [ ] AssemblyAI transcription and detail extraction
- [ ] Time calculation and missing-time buttons
- [ ] Test with real speakers of different accents, including noisy recordings

**Done when:** the example voice note produces the right confirm screen, and a failed transcription asks for text.

### Phase 3: web (Friday)
- [ ] Landing page, live trip page and demo
- [ ] Deploy to a public URL

**Done when:** someone without Telegram can see an alert happen in under a minute.

### Phase 4: test and harden (Saturday)
- [ ] Work through the tests below
- [ ] Sentry error capture, live location and data deletion

### Phase 5: submit (Sunday)
- [ ] README with setup steps
- [ ] Run `/buildbreak check` and fix anything reported as missing
- [ ] Commit the final `hackathon.md`, with the builder's approval
- [ ] Open the live URL and repo in a private browser window to confirm both are public
- [ ] Check the repo contains no secrets, then make it public
- [x] README explains what HomeSafe is and why it matters, with pictures. The form has no place for a video
- [ ] Submission screenshot: `docs/alert.png`
- [ ] The builder submits at https://buildbreak.sh/submit, choosing only partners the code proves

## Tests that must pass

- [ ] An old timer does nothing after an extension
- [ ] "I'm safe" and the end of the grace period at the same moment leave the trip in one valid state
- [ ] A tap after the alert sends the all-clear
- [ ] A double tap acts once
- [ ] The same Telegram update sent twice acts once
- [ ] A user can't act on someone else's trip
- [ ] The sweep recovers a trip whose timer never ran
- [ ] A failed alert is retried, and the user is told
- [ ] "By 9" said at 8 pm, 9:30 pm and 7 am gives the right time
- [ ] An invite token can't be used twice or after it expires
- [ ] Demo trips never send a message
- [ ] The trip page query exposes no private IDs

## Live sound after a help request

- The help alert goes out first and never waits for sound. The bot then offers the traveller "Let {contact} listen", which opens `/live/:micToken`. The contact listens at `/listen/:listenToken`. Each link does only its own job, and the trip page link does neither.
- When the first sound arrives, the contact is buzzed up to three times, 15 seconds apart, until they answer.
- Help alerts say "Listen before you call", because a ringing phone could put the traveller at risk. Missed check-in alerts still say to call.
- Sound is 16 kHz, compressed to about 8 KB a second. Each piece is deleted after about a minute, and all of it when the trip ends. One start lasts 30 minutes.
- Demo trips never create a call.

## Worldwide use

- HomeSafe is for people everywhere. The website, bot and README use no country-specific places or emergency numbers.
- Telegram doesn't give a time zone. The bot asks once, through a page that reads it from the phone (`/zone/:token`), or by typing `/timezone London`. No trip can be planned before that.
- Changing zone never moves a running trip. It clears the time on a trip that hasn't started, and asks again.
- Check-in and alert times name the zone, because the contact may be in another country.
- Voice notes and typed trips are English only for now.
