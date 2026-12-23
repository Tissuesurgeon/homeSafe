# HomeSafe

![The back of a van, with "Text me when you get home" painted on the window](public/cards/welcome-2.jpg)

"Text me when you get home." People say it all over the world. HomeSafe is for the night the text never comes.

It's a Telegram bot. Tell it where you're going and when you'll be home, and it checks that you got there. If you don't answer, it alerts someone you trust, with your route, your vehicle and, if you shared it, your last location.

- **See an alert happen in 30 seconds, no Telegram needed:** https://bold-otter-71.convex.site/demo
- **Use the bot:** https://t.me/homesafeee_bot
- **Read what we keep, and for how long:** https://bold-otter-71.convex.site/privacy

> HomeSafe is not an emergency service. It needs Telegram and an internet connection. In an emergency, call your local emergency number.

## Why it matters

In [Gallup's 2025 Global Safety Report](https://www.prnewswire.com/in/news-releases/global-safety-ratings-reach-record-high-302560123.html), 67% of women and 78% of men worldwide said they feel safe walking alone at night where they live. That leaves about one woman in three, and one man in five, who didn't say so.

Many of us already have a safety plan: we ask a friend to text when they're home. It's a kind habit with a weak spot. **It only works if someone notices that the text never came.**

- The friend waiting may have fallen asleep.
- They may think you forgot, and not want to fuss.
- When they do start to worry, they may not know which way you went, what you were travelling in, or when you should have arrived.

HomeSafe turns that silence into a message. At a time you chose, someone who agreed to help is told that you haven't checked in, and is given somewhere to start.

It can't stop something from going wrong. It can mean that someone knows sooner.

### Who it's for

- Anyone going home late, or alone
- Anyone getting into a taxi or a shared ride
- Anyone meeting someone for the first time
- Anyone finding their way around a new place
- The person at home, who would rather not lie awake waiting for a text

## See it work

Maya is leaving the station and tells HomeSafe with a voice note. These pictures are from the [live demo](https://bold-otter-71.convex.site/demo), which runs the bot's own trip rules with minutes shortened to seconds. Maya and Sam are made up.

**1. HomeSafe asks Maya if she's home.** Sam already knows that the trip has started. If Maya taps *I'm safe*, Sam is told that she's home.

![Two phones. Maya's shows the trip details and the question "Home safe?". Sam's says "Maya has started a trip", with a countdown to the alert.](docs/check-in.png)

**2. Maya doesn't answer, even when asked again. Sam gets the alert.**

![Sam's phone has turned red. It says "Maya hasn't checked in. Please call them now", with the route, the silver taxi, the last location and Maya's voice note.](docs/alert.png)

**3. Or Maya asks for help herself, and lets Sam listen.** Her phone stays silent.

![Maya's phone says "Sam is listening". Sam's phone says "You're hearing them live. They can't hear you."](docs/live-sound.png)

## How it works

1. **Choose someone you trust.** They get an invite and must agree first.
2. **Confirm your time zone once**, so "home by 9" means 9 where you are.
3. **Send a voice note or a message**, such as "Leaving the station in a silver taxi, going to Park Street, home by 9."
4. **Check the details and tap Start trip.** Your contact is told where you're going and when you should be home. The countdown runs on the server, so a dead phone can't stop it.
5. **Allow your location, if you want to.** Saying no never stops a trip or an alert.
6. **Tap I'm safe when you're home.** Your contact is told that too. Running late? Tap *15 more minutes*, and your contact gets the new time.

If you don't answer:

| When | What happens |
|---|---|
| At your arrival time | The bot asks if you're home |
| 5 minutes later | It asks again |
| 10 minutes after your arrival time | Your contact gets your route and vehicle, plus your voice note and last location if you sent them |
| Every 5 minutes after that | The alert repeats, up to 3 alerts in all, until someone responds |

Your contact can tap *I'm on it*, so you know they've seen the alert, and *I've reached them* once they have. If you tap *I'm safe*, they get the all-clear.

**In trouble now?** *Send help now* alerts your contact straight away, without waiting for your arrival time. You can then let them listen through your phone's microphone.

## What makes it different

- **Doing nothing is what raises the alarm.** You don't have to reach your phone, unlock it or press anything.
- **No new app.** It works in Telegram, for you and for your contact.
- **Your contact is kept in the picture, not kept awake.** On a normal trip they get one message when you leave and one when you're home. Neither needs an answer.
- **Your contact has said yes.** Nobody is signed up without agreeing, and they can leave at any time with `/stop`.
- **You can just say it.** One voice note is enough to plan a trip.

## Privacy

Safety shouldn't mean being tracked, so HomeSafe keeps little and deletes most of it quickly.

| What | How long it's kept |
|---|---|
| Route, vehicle, and the words of your voice note | 24 hours after the trip ends |
| Location: only the latest point, and only if you allow it | 24 hours after the trip ends |
| Live sound: only after you ask for help and turn it on | About a minute |
| Your Telegram name and ID, time zone, contact, and when each trip ended | Until you delete it |

Send `/privacy` to the bot to see what it holds about you, or to delete it. The [privacy page](https://bold-otter-71.convex.site/privacy) has the full list, including who else handles the data. One thing to know: on our current plan, AssemblyAI may use the voice notes it receives to improve its models. Typed trips avoid that.

## Built with

| | What it does here | Where |
|---|---|---|
| [Convex](https://convex.dev) | Database, trip rules, timers, webhook, live pages, live sound and website hosting | `convex/` |
| [Photon](https://photon.codes) | Sends the bot's messages, through `spectrum-ts` | `convex/lib/sendTelegram.ts` |
| [AssemblyAI](https://www.assemblyai.com) | Turns voice notes into text, and picks out the trip details through its LLM Gateway | `convex/lib/transcribe.ts`, `convex/lib/extractTrip.ts` |

The website uses React and Vite.

```mermaid
flowchart TD
  A[Voice note or message in Telegram] --> B[Convex webhook]
  B -->|voice| C[AssemblyAI: words and trip details]
  B -->|text| D[Trip rules and database in Convex]
  C --> D
  D <--> E[Timers, and a sweep every minute]
  D --> F[Outbox, with retries]
  F --> G[Photon]
  G --> H[Traveller and trusted contact in Telegram]
  D --> I[Live trip page and demo]
```

## Built so the alert gets out

An alert that fails quietly is worse than none, so most of the work went here.

- **One function changes a trip's status** (`applyEvent` in `convex/trips.ts`), so two taps at the same moment can't leave it half-changed.
- **Old timers do nothing.** Each timer carries the trip's version, which goes up when the trip changes.
- **A sweep runs every minute** and picks up any timer that was missed (`convex/timers.ts`).
- **Messages wait in an outbox** and are retried. Alerts keep retrying until the trip ends (`convex/outbox.ts`).
- **No timer or alert depends on AI.** If a voice note can't be read, the bot asks you to type.
- **Sound can't hold up an alert.** The alert goes out before the microphone page is offered.
- **158 automated tests** cover these rules (`tests/`).

## Limits

- The contact gets Telegram notifications, not a phone call. If Telegram is muted, they may miss them.
- Live sound can stop if the traveller locks their phone or leaves the page. The listener is told when it does.
- Location updates only while a HomeSafe location or live sound page is open. For updates with the phone locked, share live location in Telegram.
- Each person has one trusted contact at a time.
- Voice notes and typed trips are understood in English only.
- Telegram has to be working for any message to arrive.

## Run it yourself

You need Node.js 24, a Telegram bot from [@BotFather](https://t.me/BotFather), and an AssemblyAI key for voice notes. Use a new bot, because a bot can only have one webhook.

```sh
git clone https://github.com/Tissuesurgeon/homeSafe.git
cd homeSafe
npm install
npx convex dev
```

`npx convex dev` sets up your own backend and writes its address to `.env.local`. To receive Telegram messages, choose a cloud deployment, because Telegram can't reach one that runs only on your computer.

Leave it running, and start the website in a second terminal:

```sh
npm run dev
```

The demo at `/demo` works now, without any keys. For the bot, add these settings. Leave the value out, and Convex asks for it, which keeps it out of your terminal history:

```sh
npx convex env set TELEGRAM_BOT_TOKEN
npx convex env set TELEGRAM_BOT_USERNAME     # without the @
npx convex env set TELEGRAM_WEBHOOK_SECRET   # a long random string: letters, numbers, _ and -
npx convex env set ASSEMBLYAI_API_KEY        # for voice notes
npx convex env set APP_URL                   # the public address of your website
```

`APP_URL` turns on the trip page, location, live sound and time zone links. Without it, people set their zone by typing, such as `/timezone London`. `EXTRACTION_MODEL` is optional, and changes the model that reads trip details.

Don't set `SPECTRUM_PROJECT_ID` or `SPECTRUM_PROJECT_SECRET`. With them, Photon would replace the bot's webhook.

Then connect the bot, and check it:

```sh
npx convex run setup:registerWebhook
npx convex run setup:dressBot
npx convex run setup:checkBot
```

To make the website link to your bot, add `VITE_BOT_USERNAME=your_bot` to `.env.local`.

### Test

```sh
npm test
npm run typecheck
```

### Publish

```sh
npx convex deploy
npx @convex-dev/static-hosting deploy --skip-convex
```

Production has its own settings, so add them again with `--prod`. Set `APP_URL` to your `.convex.site` address, then run the three `setup` commands with `--prod` too.

## Project layout

```
convex/        backend: trips, timers, outbox, voice notes, location, live sound, time zones, privacy
convex/lib/    bot wording, time parsing, and calls to Telegram and AssemblyAI
src/           website: landing page, demo, trip page, live sound, privacy
tests/         automated tests
docs/          pictures in this README
art/           source for the bot's pictures
hackathon.md   build log
```

Built for [Build Break](https://buildbreak.sh).
