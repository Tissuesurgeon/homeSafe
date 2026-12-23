import type { ReactNode } from "react";
import { BOT_URL, Logo, Safety, SiteLinks, useTitle } from "./shared";

const KEPT: { what: string; why: ReactNode; until: string }[] = [
  { what: "Your Telegram name and ID", why: "We need these so that the bot can message you, and tell your contact who needs help.", until: "Until you delete it" },
  { what: "Your time zone", why: "We need this so that the bot checks on you at the right time. It doesn't tell us your exact location.", until: "Until you delete it" },
  { what: "Who your trusted contact is", why: "We save your contact's Telegram name and ID when they open your invitation.", until: "Until either of you deletes it" },
  { what: "Your route, vehicle and voice note", why: "These help your contact know where to start looking. The voice note itself stays on Telegram. We keep a link to it, and a written copy of what you said.", until: "24 hours after the trip ends" },
  { what: "Your last location", why: "Sharing your location is optional. We read it only if you allow it, and only while our location page or live sound page is open. We also receive it if you share your live location in Telegram. We keep only your latest location.", until: "24 hours after the trip ends" },
  { what: "Live sound", why: "We receive sound only after you ask for help and turn on your microphone.", until: "About a minute, or when the trip ends" },
  { what: "A record of messages we sent", why: "This holds your chat ID and shows whether each message was sent. We delete the words of a message once it has been sent.", until: "About a day, or 24 hours after the trip ends" },
  { what: "Trip times and how each trip ended", why: "This is what remains after the trip details are deleted.", until: "Until you delete it" },
];

export function Privacy() {
  useTitle("What we keep, and for how long | HomeSafe");
  return (
    <div className="policy">
      <header className="bar"><Logo /><a className="bar-link" href="/demo">Watch the demo</a></header>
      <main>
        <h1>What we keep, and for how long</h1>
        <p className="lede">
          Send <strong>/privacy</strong> to the bot to see what we keep about you, or to delete your data.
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
          <h2>Who else handles your data</h2>
          <ul>
            <li><strong>Telegram</strong> carries every message, and keeps your chat until you delete it there.</li>
            <li><strong>Convex</strong> runs our servers and stores the data above.</li>
            <li><strong>AssemblyAI</strong> turns voice notes into text. We ask them to delete it as soon as we've read it, but on our current plan they may use what they receive to improve their models. To avoid that, type your trip.</li>
          </ul>
        </section>
        <section>
          <h2>Who can see a trip</h2>
          <ul>
            <li>If you don't share your location, your trips and alerts still work.</li>
            <li>When you start a trip, your contact is told where you're going, your vehicle and when you should be home. They can't see your location, voice note or trip page unless there's an alert.</li>
            <li>Each alert includes a link to your trip page. Anyone who has the link can open the page, so be careful who you share it with. The page closes 24 hours after the trip ends.</li>
            <li>Live sound has its own separate link, sent only to your contact.</li>
          </ul>
        </section>
        <a className="btn" href={BOT_URL}>Open in Telegram</a>
      </main>
      <footer className="foot"><SiteLinks /><Safety /></footer>
    </div>
  );
}
