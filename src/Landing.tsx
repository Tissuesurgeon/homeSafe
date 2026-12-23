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

/** Words between asterisks are button names, shown in bold quotes. */
const say = (text: string) =>
  text.split("*").map((part, i) => (i % 2 ? <strong key={i}>"{part}"</strong> : part));

const started = bot.contactTripStarted(trip, DEMO_TRAVELLER, "UTC", at("20:02"));
started.body = started.body?.replace(", UTC", "");

type Stop = { time: string; step: string; you: ReactNode; contact: ReactNode; loud?: boolean };
const STEPS: Stop[] = [
  { time: "8:02", step: "Before you leave", you: <VoiceNote words={bot.EXAMPLE_NOTE} />, contact: <Bubble message={started} /> },
  { time: "9:00", step: "When you should be home", you: <Bubble message={bot.checkIn(trip)} />, contact: `${DEMO_CONTACT} doesn't need to do anything yet. If you tap *I'm safe* now, ${DEMO_CONTACT} gets a message saying that you're home.` },
  { time: "9:05", step: "If you don't answer", you: <Bubble message={bot.nudge(trip, DEMO_CONTACT)} />, contact: `${DEMO_CONTACT} doesn't get an alert yet. The bot gives you a second chance to answer first.` },
  { time: "9:10", step: "If you still don't answer", loud: true, you: "Your battery may be flat, you may have no signal, or something may be wrong. HomeSafe can't tell which, so it always sends the alert.", contact: <Bubble message={alarm} /> },
  { time: "9:31", step: "When you're safe", you: `You tap *I'm safe*, or ${DEMO_CONTACT} taps *I've reached them*. Either one ends the alert.`, contact: <Bubble message={bot.allClearContact(DEMO_TRAVELLER)} /> },
];

const IDEA: [string, string][] = [
  ["You tell it when you'll be home.", "Before you leave, send the bot a voice note or a text message. Say where you're going and what time you'll be home. When you start the trip, your contact gets a message."],
  ["It checks that you got home.", "At that time, the bot asks if you're home safe. Tap *I'm safe*, and your contact is told that you're home."],
  ["If you don't answer, it alerts your contact.", "After 10 minutes, the person you chose gets a message with your route and your vehicle. If you shared your location, they also see where you last were."],
];

const WHEN = [
  "Going home late or alone",
  "Taking a taxi or a shared ride",
  "Meeting someone for the first time",
  "Travelling in a place you don't know",
  "Walking home at night",
];

const SETUP: [string, string][] = [
  ["Choose your trusted contact", "Open the bot and send an invitation to someone you trust. They must agree before you can start a trip."],
  ["Set your time zone", "You only need to do this once. It lets HomeSafe check on you at the right time, wherever you live."],
  ["Send your first trip", "Tell the bot where you're going and when you'll be home. Check that the details are correct, then tap *Start trip*."],
];

const ASKED: [string, string][] = [
  ["Do we both need Telegram?", "Yes. You and your contact both need Telegram and an internet connection. You don't need to install any other app."],
  ["How much does it cost?", "HomeSafe is free."],
  ["Will it disturb my contact?", "On a normal trip, your contact gets one message when you start and one when you're home. If you need more time or cancel the trip, they are told that too. They get an alert only if you don't answer, or if you ask for help."],
  ["What if I'm running late?", "Tap *15 more minutes*, and the bot will check on you later. If the alert has already been sent, tap *I'm safe* and the bot will tell your contact that you're safe."],
  ["What if my phone dies?", "Once your trip has started, the alert will still be sent. The countdown runs on our servers, not on your phone."],
  ["Does HomeSafe track where I go?", "No. Sharing your location is optional. We keep only your latest location, not a record of everywhere you've been, and your contact sees it only if there's an alert. Your location updates while the HomeSafe page is open. If you want it to update while your phone is locked, use Telegram's live location instead."],
  ["Does it call the police or an ambulance?", "No. HomeSafe is not an emergency service. It only sends a message to the person you chose. In an emergency, call your local emergency number."],
  ["Which languages does it understand?", "HomeSafe understands only English for now. This applies to both voice notes and typed messages."],
];

const Side = ({ who, step, children }: { who: "You" | "Your contact"; step?: string; children: ReactNode }) => (
  <div className={`side side-${who === "You" ? "you" : "contact"}${typeof children === "string" ? " side-said" : ""}`}>
    {step && <h3 className="step">{step}</h3>}
    <span className="side-who">{who}</span>
    {typeof children === "string" ? <p>{say(children)}</p> : children}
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
              HomeSafe is a free Telegram bot that checks that you got home. If you don't answer, it
              sends a message to someone you trust.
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
            Friends often say, "Text me when you get home." But this only works if your friend
            notices that you didn't text. They might be asleep, or they might think you forgot.
          </p>
          <p className="lede">
            <strong>HomeSafe does this job for them.</strong> You tell it what time you'll be home,
            and it checks on you at that time. If you don't answer, it alerts the person you chose.
          </p>
        </div>
        <ol className="idea">
          {IDEA.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{say(text)}</p></li>)}
        </ol>
        <div className="when">
          <h3>When to use HomeSafe</h3>
          <ul>{WHEN.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      </section>

      <section className="evening" aria-labelledby="evening-title">
        <h2 id="evening-title">How a trip works</h2>
        <p className="evening-who">
          In this example, you are {DEMO_TRAVELLER}, and your trusted contact is {DEMO_CONTACT}. You said you would
          be home by 9 pm. This is what happens if you don't answer.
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
          <h2>If your phone dies, HomeSafe still works.</h2>
          <p>
            The countdown runs on our servers, not on your phone. Once your trip has started, the
            alert will still be sent if your battery is flat, your phone is stolen or you have no
            signal.
          </p>
          <a className="btn btn-light" href="/demo">Try the demo</a>
        </div>
        <NightStreet />
      </section>

      <section className="aid" aria-labelledby="aid-title">
        <div className="aid-words">
          <h2 id="aid-title">In trouble? Let your contact listen.</h2>
          <p className="lede">
            You don't have to wait until you're late. Tap <strong>"Send help now"</strong>, and your
            contact is alerted straight away. You can then turn on your microphone, so that they can
            hear what's happening around you.
          </p>
          <ul>
            <li><strong>Your phone stays silent.</strong> The screen goes dark. Your contact can hear you, but you won't hear them.</li>
            <li><strong>Your contact is told when the sound starts.</strong> HomeSafe sends them up to three messages, until they answer. The sound reaches them about two seconds later.</li>
            <li><strong>Your contact is asked to listen before calling you.</strong> If your phone rings, it could put you in danger.</li>
          </ul>
          <a className="btn" href="/demo#help">Try this in the demo</a>
        </div>
        <div className="aid-phones" role="img" aria-label="Your phone, dark and silent, says Sam is listening. Your contact's phone says Maya is calling.">
          <div className="mini mini-you"><MicScreen heard /></div>
          <div className="mini mini-contact"><CallScreen answered={false} /></div>
        </div>
      </section>

      <section className="quiet" aria-labelledby="quiet-title">
        <div className="quiet-phone" role="img" aria-label="Your contact's phone on a normal night. At 8:02 it says Maya has started a trip. At 8:57 it says Maya is home safe.">
          <span>10:42</span>
          <p><time>8:02</time>{DEMO_TRAVELLER} has started a trip.</p>
          <p><time>8:57</time>{DEMO_TRAVELLER} is home safe.</p>
        </div>
        <div>
          <h2 id="quiet-title">What your contact sees on a normal night</h2>
          <p className="lede">Your contact gets one message when you start your trip, and another when you tap <strong>"I'm safe"</strong>. They don't need to do anything.</p>
          <ul>
            <li><strong>Your contact must agree first.</strong> Nobody becomes a contact without saying yes, and they can stop at any time.</li>
            <li><strong>Your trip details are deleted after a day.</strong> We delete your route, your vehicle, the words of your voice note and your last location 24 hours after the trip ends.</li>
            <li><strong>Live sound is deleted quickly.</strong> The sound starts only when you turn it on, and we delete it after about a minute.</li>
            <li><strong>Voice notes are optional.</strong> You can type your trip instead. If you send a voice note, a company called AssemblyAI turns it into text, and we ask them to delete it straight away.</li>
            <li><strong>You can delete your data.</strong> Send <strong>/privacy</strong> to the bot. You can also <a href="/privacy">read about what we keep</a>.</li>
          </ul>
        </div>
      </section>

      <section className="setup" aria-labelledby="setup-title">
        <h2 id="setup-title">How to set it up</h2>
        <ol>{SETUP.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{say(text)}</p></li>)}</ol>
        <a className="btn btn-light" href={BOT_URL}>Open in Telegram</a>
      </section>

      <section className="know" aria-labelledby="know-title">
        <h2 id="know-title">Common questions</h2>
        <dl>{ASKED.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{say(text)}</dd></div>)}</dl>
      </section>

      <footer className="last-stop">
        <p className="calls"><strong>Get home safely, wherever home is.</strong></p>
        <a className="btn" href={BOT_URL}>Open in Telegram</a>
        <SiteLinks />
        <Safety />
      </footer>
    </div>
  );
}
