# HomeSafe

![The back of a van, with "Text me when you get home" painted on the window](public/cards/welcome-2.jpg)

"Text me when you get home." HomeSafe is a Telegram bot for the times you don't.

Tell it where you're going and when you'll be back. It checks that you got there. If you don't answer, it alerts the person you chose.

- **Try the demo, no Telegram needed:** https://bold-otter-71.convex.site/demo
- **Use the bot:** https://t.me/homesafeee_bot
- **What we keep, and for how long:** https://bold-otter-71.convex.site/privacy

> HomeSafe is not an emergency service. It needs Telegram and an internet connection. In an emergency, call your local emergency number.

## How it works

1. **Choose someone you trust.** They get an invite and must agree first.
2. **Confirm your time zone once**, so "home by 9" means 9 where you are.
3. **Send a voice note or a message**, such as "Leaving the station in a silver taxi, going to Park Street, home by 9."
4. **Check the details and tap Start trip.** From here the countdown runs on the server, so a dead phone can't stop it.
5. **Allow your location, if you want to.** If there's an alert, your contact sees where you last were.
6. **Tap I'm safe when you're home.** Your contact never hears about the trip.

If you don't answer:

| When | What happens |
|---|---|
| At your arrival time | The bot asks if you're home |
| 5 minutes later | It asks again |
| 10 minutes after your arrival time | Your contact gets your route, vehicle, voice note and last location |
| Every 5 minutes after that | The alert repeats, up to 3 alerts in all, until someone responds |

**In trouble now?** *Send help now* alerts your contact straight away. You can then let them listen through your phone's microphone, while your phone stays silent.

## Built with

| | What it does here | Where |
|---|---|---|
| [Convex](https://convex.dev) | Database, trip rules, timers, webhook, live pages and website hosting | `convex/` |
| [Photon](https://photon.codes) | Sends the bot's messages, through `spectrum-ts` | `convex/lib/sendTelegram.ts` |
| [AssemblyAI](https://www.assemblyai.com) | Turns voice notes into text, and picks out the trip details through its LLM Gateway | `convex/lib/transcribe.ts`, `convex/lib/extractTrip.ts` |

The website uses React and Vite.

## Built so the alert gets out

- **One function changes a trip's status** (`applyEvent` in `convex/trips.ts`), so two taps at the same moment can't leave it half-changed.
- **Old timers do nothing.** Each timer carries the trip's version, which goes up when the trip changes.
- **A sweep runs every minute** and picks up any timer that was missed (`convex/timers.ts`).
- **Messages wait in an outbox** and are retried. Alerts keep retrying until the trip ends (`convex/outbox.ts`).
- **No timer or alert depends on AI.** If a voice note can't be read, the bot asks you to type.
- **Sound can't hold up an alert.** The alert goes out before the microphone page is offered.

## Limits

- The contact gets Telegram notifications, not a phone call. If Telegram is muted, they may miss them.
- Live sound can stop if the traveller locks their phone or leaves the page. The listener is told when it does.
- Location updates only while the HomeSafe location page is open. For updates with the phone locked, share live location in Telegram.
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
art/           source for the bot's pictures
hackathon.md   build log
```

Built for [Build Break](https://buildbreak.sh).
