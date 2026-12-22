import type { ReactNode } from "react";
import { BOT_URL, Logo, Safety, SiteLinks, useTitle } from "./shared";

const KEPT: { what: string; why: ReactNode; until: string }[] = [
  { what: "Your Telegram name and ID", why: "So the bot can message you and tell your contact who needs help.", until: "Until you delete it" },
  { what: "Your time zone", why: "So \"home by 9\" means 9 where you are. It isn't your location.", until: "Until you delete it" },
  { what: "Who your trusted contact is", why: "Their Telegram name and ID, saved when they open your invite.", until: "Until either of you deletes it" },
  { what: "Your route, vehicle and voice note", why: "So your contact knows where to start looking. The voice note stays on Telegram. We keep a reference to it, and its words.", until: "24 hours after the trip ends" },
  { what: "Your last location", why: "Optional. It's read only while our location page or live sound page is open and you've allowed it, or if you share live location in Telegram. One point only: each new one replaces the last.", until: "24 hours after the trip ends" },
  { what: "Live sound", why: "Only after you ask for help and turn your microphone on.", until: "About a minute, or when the trip ends" },
  { what: "A record of messages we sent", why: "Your chat ID and whether each message arrived. The words are cleared once it's sent.", until: "About a day, or 24 hours after the trip ends" },
  { what: "Trip times and how each trip ended", why: "The record that's left once the details are gone.", until: "Until you delete it" },
];

export function Privacy() {
  useTitle("What we keep, and for how long | HomeSafe");
  return (
    <div className="policy">
      <header className="bar"><Logo /><a className="bar-link" href="/demo">Watch the demo</a></header>
      <main>
        <h1>What we keep, and for how long</h1>
        <p className="lede">
          Send <strong>/privacy</strong> to the bot to see what it holds about you, or to delete it all.
        </p>
        <dl className="kept">
          {KEPT.map((k) => (
            <div key={k.what}>
              <dt>{k.what}</dt>
              <dd>{k.why}</dd>
              <dd className="kept-until">{k.until}</dd>
            </div>
          ))}
        </dl>
        <section>
          <h2>Who else handles it</h2>
          <ul>
            <li><strong>Telegram</strong> carries every message, and keeps your chat until you delete it there.</li>
            <li><strong>Convex</strong> runs our servers and stores the data above.</li>
            <li><strong>AssemblyAI</strong> turns voice notes into text. We ask them to delete it as soon as we've read it, but on our current plan they may use what they receive to improve their models. To avoid that, type your trip.</li>
          </ul>
        </section>
        <section>
          <h2>Who can see a trip</h2>
          <ul>
            <li>Saying no to location never stops a trip or an alert.</li>
            <li>Your contact sees nothing until there's an alert.</li>
            <li>Alerts include a link to your trip page. Anyone with that link can open it, so share it with care. It closes 24 hours after the trip ends.</li>
            <li>Live sound has its own separate link, sent only to your contact.</li>
          </ul>
        </section>
        <a className="btn" href={BOT_URL}>Open in Telegram</a>
      </main>
      <footer className="foot"><SiteLinks /><Safety /></footer>
    </div>
  );
}
