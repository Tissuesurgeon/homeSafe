import { useQuery } from "convex/react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../convex/_generated/api";
import { formatAge } from "../convex/lib/time";
import { locationAllowed, sendPoint, settingsOpener, useLocationSender, type LocationProblem } from "./position";
import { Logo, Notice, useNow, useTitle } from "./shared";
import { useAwake, useTelegramPage } from "./telegram";

const PROBLEMS: Record<LocationProblem, string> = {
  blocked: "Your phone said no. Allow location for Telegram in your phone's settings, then try again.",
  off: "Location looks switched off. Turn it on in your phone's settings, then come back here.",
  slow: "Your phone is taking a while to find you. Moving near a window can help. Still trying.",
  unsupported: "This app can't read your location. Update Telegram, or open this page in your phone's browser.",
  offline: "No connection. I'll send your location when it's back.",
};

// Coming back after Stop shouldn't quietly start it again.
const stopKey = (token: string) => `location-stopped-${token}`;
const wasStopped = (token: string) => { try { return sessionStorage.getItem(stopKey(token)) !== null; } catch { return false; } };
const markStopped = (token: string, stopped: boolean) => {
  try { if (stopped) sessionStorage.setItem(stopKey(token), "1"); else sessionStorage.removeItem(stopKey(token)); } catch { /* private window */ }
};
const ago = (ms: number) => (ms < 5_000 ? "just now" : ms < 60_000 ? `${Math.floor(ms / 1000)} seconds ago` : formatAge(ms));

/** Opened from the bot after a trip starts. Sends the traveller's last known point. */
export function Location({ token }: { token: string }) {
  const trip = useQuery(api.location.get, { token });
  const now = useNow();
  const [on, setOn] = useState(false);
  const [settings, setSettings] = useState<(() => void) | null>(null);
  const { sentAt, problem, stopped } = useLocationSender(
    on, useCallback((point) => sendPoint(api.location.send, token, point), [token]),
  );
  useTitle("Your location | HomeSafe");
  useTelegramPage("#cfeafa");
  useAwake(on);

  useEffect(() => { void settingsOpener().then((open) => setSettings(() => open)); }, []);
  // Already allowed on an earlier visit: carry on without asking.
  useEffect(() => {
    if (!wasStopped(token)) void locationAllowed().then((yes) => { if (yes) setOn(true); });
  }, [token]);
  useEffect(() => { if (problem === "blocked" || problem === "unsupported" || stopped) setOn(false); }, [problem, stopped]);

  if (trip === undefined) return <Notice title="Opening..."><p>This needs an internet connection.</p></Notice>;
  if (trip === null) return <Notice title="This link has closed."><p>Start a trip in your chat to get a new one.</p></Notice>;
  if (trip.ended || stopped) return <Notice title="Your trip has ended."><p>HomeSafe has stopped reading your location. You can close this page.</p></Notice>;

  const start = () => { markStopped(token, false); setOn(true); };
  const stop = () => { markStopped(token, true); setOn(false); };
  const { contactName } = trip;

  return (
    <div className="zone place">
      <header className="bar"><Logo /></header>
      <main>
        <div role="status">
          <h1>{!on ? "Let HomeSafe use your location" : sentAt ? "Your location is on" : problem ? "I can't see your location yet" : "Finding you..."}</h1>
          <p className="lede">
            {!on ? `If you don't get home, ${contactName} will see where you last were.`
              : sentAt ? `Last sent ${ago(now - sentAt)}.`
              : problem ? "I'll keep trying while this page is open." : "If your phone asks, tap Allow."}
          </p>
        </div>
        {problem && <p role="alert" className="place-problem">{PROBLEMS[problem]}</p>}
        <div className="zone-actions">
          {on
            ? <button className="btn btn-plain" type="button" onClick={stop}>Stop</button>
            : <button className="btn" type="button" onClick={start}>{problem ? "Try again" : "Allow my location"}</button>}
          {!on && problem === "blocked" && settings && <button className="btn btn-plain" type="button" onClick={settings}>Open settings</button>}
        </div>
        <ul>
          <li><strong>It updates while this page is open.</strong> If you lock your phone or leave, it stops until you come back.</li>
          <li><strong>To keep it going with your phone locked,</strong> share live location in the chat instead: tap the paperclip, then Location, then Share Live Location.</li>
          <li><strong>{contactName} only sees it if there's an alert.</strong> We keep one point, never your path, and delete it 24 hours after your trip ends.</li>
        </ul>
      </main>
    </div>
  );
}
