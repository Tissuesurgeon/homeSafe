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

const KNOW: [string, string][] = [
  ["It works wherever Telegram does", "You and your contact both need Telegram and an internet connection. There's no app to install and nothing to pay."],
  ["Your location is optional", "After you start a trip, the bot can ask your phone for your location. Your contact sees the last point only if there's an alert. It updates while the HomeSafe page is open. To keep it going with your phone locked, use Telegram's live location."],
  ["It keeps your time", "You confirm your time zone once, so \"home by 9\" means 9 where you are. If you travel, send /timezone to change it."],
  ["It understands English for now", "Voice notes and typed trips both need to be in English."],
  ["It isn't an emergency service", "HomeSafe tells the person you chose. It doesn't contact the police or an ambulance. In an emergency, call your local emergency number."],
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
              tells someone you trust.
            </p>
            <div className="actions">
              <a className="btn btn-light" href={BOT_URL}>Open in Telegram</a>
              <a className="btn btn-line" href="/demo">See a 30-second alert</a>
            </div>
          </Van>
        </main>
        <div className="tarmac" aria-hidden="true" />
      </div>

      <section className="evening" aria-labelledby="evening-title">
        <h2 id="evening-title">How it works</h2>
        <p className="evening-who">
          You tell the bot where you're going and when you'll be home. Here, you're {DEMO_TRAVELLER}, and
          the person you chose is {DEMO_CONTACT}.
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

      <section className="know" aria-labelledby="know-title">
        <h2 id="know-title">Good to know</h2>
        <dl>{KNOW.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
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
