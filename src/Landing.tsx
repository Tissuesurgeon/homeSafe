import type { ReactNode } from "react";
import type { Doc } from "../convex/_generated/dataModel";
import * as bot from "../convex/lib/messages";
import { Bubble, VoiceNote } from "./Phone";
import { BOT_URL, Logo, Safety, useTitle } from "./shared";
import { NightStreet, TopTrotro, Trotro } from "./Trotro";

// The page shows the bot's real wording, for one made-up evening.
const at = (time: string) => Date.parse(`2026-12-22T${time}:00Z`);
const trip = {
  _id: "example", isDemo: false, from: "Osu", to: "Madina", vehicle: "blue Corolla",
  dueAt: at("21:00"), alertKind: "missed", shareToken: "",
  lastLocation: { lat: 5.6, lng: -0.2, at: at("20:56") },
} as unknown as Doc<"trips">;

type Stop = { time: string; ama?: ReactNode; kofi?: ReactNode; loud?: boolean };
const EVENING: Stop[] = [
  { time: "8:02", ama: <VoiceNote words="Leaving Osu in a blue Corolla, going to Madina, home by 9." />, kofi: "Kofi is watching the match." },
  { time: "9:00", ama: <Bubble message={bot.checkIn(trip)} />, kofi: "Still watching the match. One tap from Ama now, and he'd never hear a thing." },
  { time: "9:05", ama: <Bubble message={bot.nudge(trip, "Kofi")} />, kofi: "Extra time." },
  { time: "9:10", loud: true, ama: "Ama's phone died somewhere near Atomic Junction. The countdown doesn't need it.", kofi: <Bubble message={bot.alert(trip, "Ama", "UTC", at("21:10"))} /> },
  { time: "9:31", ama: <Bubble message={bot.allClearUser("Kofi", true)} />, kofi: "Kofi called the house. Her sister picked up. He taps I've reached them." },
];

const Side = ({ who, children }: { who: string; children: ReactNode }) =>
  children ? (
    <div className={`side side-${who.toLowerCase()}${typeof children === "string" ? " side-said" : ""}`}>
      <span className="side-who">{who}</span>
      {typeof children === "string" ? <p>{children}</p> : children}
    </div>
  ) : null;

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
          <Trotro slogan={<h1>Text me when <em>you get home</em></h1>}>
            <p className="lede">
              And if you don't? HomeSafe checks on you, then tells the person you chose.
            </p>
            <div className="actions">
              <a className="btn btn-light" href={BOT_URL}>Open in Telegram</a>
              <a className="btn btn-line" href="/demo">See a 30-second alert</a>
            </div>
          </Trotro>
        </main>
        <div className="tarmac" aria-hidden="true" />
      </div>

      <section className="evening" aria-labelledby="evening-title">
        <h2 id="evening-title">The night Ama didn't text</h2>
        <div className="journey">
          <div className="lane" aria-hidden="true"><TopTrotro /></div>
          <ol>
            {EVENING.map((stop) => (
              <li key={stop.time} className={stop.loud ? "stop stop-loud" : "stop"}>
                <Side who="Ama">{stop.ama}</Side>
                <time className="stone">{stop.time}</time>
                <Side who="Kofi">{stop.kofi}</Side>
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

      <section className="quiet" aria-labelledby="quiet-title">
        <div className="quiet-phone" role="img" aria-label="Kofi's phone on a normal night, with no messages on it">
          <span>10:42</span>
          <p>No messages</p>
        </div>
        <div>
          <h2 id="quiet-title">What Kofi sees on a normal night</h2>
          <p className="lede">Nothing. If you get home and say so, he never knows you travelled.</p>
          <ul>
            <li><strong>He said yes first.</strong> Nobody becomes a contact without agreeing, and he can stop at any time.</li>
            <li><strong>Your trip is deleted a day later.</strong> That's the route, the voice note and the last location. We only ever keep one location point, never your path.</li>
            <li><strong>Live sound is only for emergencies.</strong> If you ask for help, you can let him hear what's happening. It starts only when you turn it on, and each second is deleted after about a minute.</li>
            <li><strong>Voice notes are optional.</strong> AssemblyAI turns them into text, and we ask them to delete it straight away. Or just type.</li>
          </ul>
        </div>
      </section>

      <footer className="last-stop">
        <p className="calls">Circle, Kaneshie, Lapaz, Madina, Tema, Kasoa. <strong>Wherever home is.</strong></p>
        <a className="btn" href={BOT_URL}>Open in Telegram</a>
        <Safety />
      </footer>
    </div>
  );
}
