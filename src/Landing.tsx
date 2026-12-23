import type { ReactNode } from "react";
import type { Doc } from "../convex/_generated/dataModel";
import * as bot from "../convex/lib/messages";
import { DEMO_CONTACT, DEMO_DETAILS, DEMO_TRAVELLER } from "../convex/lib/demoChat";
import { CallScreen, MicScreen } from "./CallScreens";
import { Bubble, VoiceNote } from "./Phone";
import { BOT_URL, Logo, Safety, SiteLinks, useTitle } from "./shared";
import { NightStreet, TopVan, Van } from "./Van";

// The page shows the bot's real wording, for one made-up trip.
const at = (time: string) => Date.parse(`2026-12-22T${time}:00Z`);
const trip = {
  _id: "example", isDemo: false, ...DEMO_DETAILS,
  dueAt: at("21:00"), alertKind: "missed", shareToken: "",
  lastLocation: { lat: 0, lng: 0, at: at("20:56") },
} as unknown as Doc<"trips">;
const alarm = bot.alert(trip, DEMO_TRAVELLER, "UTC", at("21:10"));
// The bot names the time zone. This example isn't anywhere in particular.
alarm.body = alarm.body?.replace(", UTC", "");

type Stop = { time: string; step: string; you: ReactNode; contact: ReactNode; loud?: boolean };
const STEPS: Stop[] = [
  { time: "8:02", step: "Before you go", you: <VoiceNote words={bot.EXAMPLE_NOTE} />, contact: "Nothing. Your contact isn't told that you're travelling." },
  { time: "9:00", step: "When you're due home", you: <Bubble message={bot.checkIn(trip)} />, contact: "Still nothing. Tap I'm safe now, and they never hear about it." },
  { time: "9:05", step: "If you don't answer", you: <Bubble message={bot.nudge(trip, DEMO_CONTACT)} />, contact: "Still nothing. You get a second chance first." },
  { time: "9:10", step: "10 minutes late", loud: true, you: "It could be a flat battery, no signal, or something worse. The alert goes out anyway.", contact: <Bubble message={alarm} /> },
  { time: "9:31", step: "When you're safe", you: "You tap I'm safe, or your contact taps I've reached them. Either one ends the alert.", contact: <Bubble message={bot.allClearContact(DEMO_TRAVELLER)} /> },
];

const IDEA: [string, string][] = [
  ["You say when you'll be home.", "Send the bot a voice note or a message before you set off."],
  ["It asks if you made it.", "Tap I'm safe, and that's the end of it. Nobody else is told."],
  ["No answer? It tells your person.", "Someone you chose gets your route, your vehicle and, if you allowed it, your last location."],
];

const WHEN = [
  "You're heading home late, or alone",
  "You're getting into a taxi or a shared ride",
  "You're meeting someone for the first time",
  "You're finding your way around a new place",
  "Someone at home would otherwise wait up for you",
];

const SETUP: [string, string][] = [
  ["Choose your person", "Open the bot and send your invite to someone you'd want to come looking for you. They have to agree first."],
  ["Set your time zone", "Once is enough. It makes \"home by 9\" mean 9 where you are."],
  ["Send your first trip", "Say where you're going and when you'll be home. Check what the bot understood, then tap Start trip."],
];

const ASKED: [string, string][] = [
  ["Do we both need Telegram?", "Yes. You and your contact both need Telegram and an internet connection. There's no other app to install."],
  ["What does it cost?", "Nothing. HomeSafe is free."],
  ["Will it bother my contact?", "Only if you don't answer, or you ask for help. If you get home and say so, they never hear about the trip."],
  ["What if I'm just running late?", "Tap 15 more minutes, and the bot checks on you later. If an alert has already gone out, tap I'm safe and your contact is told."],
  ["What if my phone dies?", "Once your trip has started, the alert still goes out. The countdown runs on our servers, not on your phone."],
  ["Does it follow where I go?", "No. Location is optional, and we keep only the latest point, never your path. Your contact sees it only if there's an alert. It updates while the HomeSafe page is open. To keep it going with your phone locked, use Telegram's live location."],
  ["Does it call the police or an ambulance?", "No. HomeSafe isn't an emergency service. It tells the person you chose. In an emergency, call your local emergency number."],
  ["Which languages does it understand?", "Only English for now, for both voice notes and typed trips. It works in any time zone."],
];

const Side = ({ who, step, children }: { who: "You" | "Your contact"; step?: string; children: ReactNode }) => (
  <div className={`side side-${who === "You" ? "you" : "contact"}${typeof children === "string" ? " side-said" : ""}`}>
    {step && <h3 className="step">{step}</h3>}
    <span className="side-who">{who}</span>
    {typeof children === "string" ? <p>{children}</p> : children}
  </div>
);

export function Landing() {
  useTitle("HomeSafe: text me when you get home");
  return (
    <div className="landing">
      <div className="hero">
        <header className="bar">
          <Logo />
          <a className="bar-link" href="/demo">Watch the demo</a>
        </header>
        <main className="hero-main">
          <Van slogan={<h1>Text me when <em>you get home</em></h1>}>
            <p className="lede">
              HomeSafe is a free Telegram bot that checks you got home. If you don't answer, it
              messages someone you trust.
            </p>
            <div className="actions">
              <a className="btn btn-light" href={BOT_URL}>Open in Telegram</a>
              <a className="btn btn-line" href="/demo">See a 30-second alert</a>
            </div>
          </Van>
        </main>
        <div className="tarmac" aria-hidden="true" />
      </div>

      <section className="what" aria-labelledby="what-title">
        <div className="what-words">
          <h2 id="what-title">What is HomeSafe?</h2>
          <p className="lede">
            You know when a friend says "text me when you get home"? It only works if they notice
            that the text never came. They might be asleep. They might think you forgot.
          </p>
          <p className="lede">
            <strong>HomeSafe does the noticing.</strong> It's a chat in Telegram that expects you
            home at a time you choose, and tells someone if you don't answer.
          </p>
        </div>
        <ol className="idea">
          {IDEA.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
        <div className="when">
          <h3>Use it when</h3>
          <ul>{WHEN.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      </section>

      <section className="evening" aria-labelledby="evening-title">
        <h2 id="evening-title">One trip, minute by minute</h2>
        <p className="evening-who">
          Say you're {DEMO_TRAVELLER}, due home at 9, and the person you chose is {DEMO_CONTACT}. This is what
          each of you sees if you don't answer.
        </p>
        <div className="journey">
          <div className="lane" aria-hidden="true"><TopVan /></div>
          <ol>
            {STEPS.map((stop) => (
              <li key={stop.time} className={stop.loud ? "stop stop-loud" : "stop"}>
                <Side who="You" step={stop.step}>{stop.you}</Side>
                <time className="stone">{stop.time}</time>
                <Side who="Your contact">{stop.contact}</Side>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="night">
        <div className="night-words">
          <h2>Your phone can die. We keep counting.</h2>
          <p>
            The countdown runs on our servers. Once your trip has started, a flat battery, a stolen
            phone or no network at your end can't stop the alert.
          </p>
          <a className="btn btn-light" href="/demo">Try it without Telegram</a>
        </div>
        <NightStreet />
      </section>

      <section className="aid" aria-labelledby="aid-title">
        <div className="aid-words">
          <h2 id="aid-title">In trouble? Let them hear it.</h2>
          <p className="lede">
            You don't have to wait for the clock. Tap <strong>Send help now</strong> and your contact
            is alerted straight away. One more tap lets them listen through your phone.
          </p>
          <ul>
            <li><strong>Your phone stays silent.</strong> The screen goes dark, and nothing your contact does makes a sound at your end.</li>
            <li><strong>Their phone buzzes until they answer.</strong> Up to three times. Then they hear what you hear, a couple of seconds later.</li>
            <li><strong>They're told to listen before they call.</strong> A ringing phone could give you away.</li>
          </ul>
          <a className="btn" href="/demo#help">Try it in the demo</a>
        </div>
        <div className="aid-phones" role="img" aria-label="Your phone, dark and silent, says Sam is listening. Your contact's phone says Maya is calling.">
          <div className="mini mini-you"><MicScreen heard /></div>
          <div className="mini mini-contact"><CallScreen answered={false} /></div>
        </div>
      </section>

      <section className="quiet" aria-labelledby="quiet-title">
        <div className="quiet-phone" role="img" aria-label="Your contact's phone on a normal night, with no messages on it">
          <span>10:42</span>
          <p>No messages</p>
        </div>
        <div>
          <h2 id="quiet-title">What your contact sees on a normal night</h2>
          <p className="lede">Nothing. If you get home and say so, they never know you travelled.</p>
          <ul>
            <li><strong>They said yes first.</strong> Nobody becomes a contact without agreeing, and they can stop at any time.</li>
            <li><strong>Your trip is deleted a day later.</strong> That's the route, the voice note and the last location. We only ever keep one location point, never your path.</li>
            <li><strong>Live sound isn't kept.</strong> It starts only when you turn it on, and each second is deleted after about a minute.</li>
            <li><strong>Voice notes are optional.</strong> AssemblyAI turns them into text, and we ask them to delete it straight away. Or just type.</li>
            <li><strong>You can delete everything.</strong> Send /privacy to the bot, or <a href="/privacy">read what we keep</a>.</li>
          </ul>
        </div>
      </section>

      <section className="setup" aria-labelledby="setup-title">
        <h2 id="setup-title">Set it up before you need it</h2>
        <ol>{SETUP.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
        <a className="btn btn-light" href={BOT_URL}>Open in Telegram</a>
      </section>

      <section className="know" aria-labelledby="know-title">
        <h2 id="know-title">Questions you might have</h2>
        <dl>{ASKED.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
      </section>

      <footer className="last-stop">
        <p className="calls"><strong>Wherever home is.</strong></p>
        <a className="btn" href={BOT_URL}>Open in Telegram</a>
        <SiteLinks />
        <Safety />
      </footer>
    </div>
  );
}
