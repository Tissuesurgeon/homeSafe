import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { cleanZone, formatTime, zoneName } from "../convex/lib/time";
import { BOT_URL, Logo, Notice, useNow, useTitle } from "./shared";
import { closePage, useTelegramPage } from "./telegram";

const detected = cleanZone(Intl.DateTimeFormat().resolvedOptions().timeZone ?? "");
const listed = (): string[] => {
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return [...new Set([...(detected ? [detected] : []), ...all, "UTC"])].sort();
};

/** Opened from the bot. Reads the zone from the phone and saves it in one tap. */
export function Zone({ token }: { token: string }) {
  const link = useQuery(api.zone.get, { token });
  const save = useMutation(api.zone.set);
  const now = useNow();
  const [zones] = useState(listed);
  const [zone, setZone] = useState(detected);
  const [choosing, setChoosing] = useState(!detected);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useTitle("Set your time zone | HomeSafe");
  useTelegramPage("#cfeafa");

  if (saved && zone) {
    return (
      <Notice title={`You're on ${zoneName(zone)}.`}>
        <p>Go back to your chat to start a trip.</p>
        <button className="btn" type="button" onClick={() => { if (!closePage()) window.location.href = BOT_URL; }}>Back to the chat</button>
      </Notice>
    );
  }
  if (link === undefined) return <Notice title="Opening..."><p>This needs an internet connection.</p></Notice>;
  if (link === null || link.expiresAt <= now) {
    return <Notice title="This link has been used or has expired."><p>Send <strong>/timezone</strong> to the bot for a new one.</p></Notice>;
  }

  const submit = async () => {
    if (!zone) return;
    setBusy(true);
    setProblem(null);
    try {
      if (await save({ token, timeZone: zone })) setSaved(true);
      else setProblem("That didn't work. Send /timezone to the bot for a new link.");
    } catch {
      setProblem("That didn't reach HomeSafe. Check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <div className="zone">
      <header className="bar"><Logo /></header>
      <main>
        <div>
          <h1>Is this your time now?</h1>
          <p className="zone-clock">{zone ? formatTime(now, zone) : "Not set"}</p>
          <p className="lede">{zone ? zoneName(zone) : "Choose the biggest city in your time zone."}</p>
        </div>
        {choosing && (
          <label className="zone-pick">
            Time zone
            <select value={zone ?? ""} onChange={(e) => setZone(e.target.value || null)}>
              {!zone && <option value="">Choose one</option>}
              {zones.map((z) => <option key={z} value={z}>{`${z.split("/").slice(0, -1).join(", ").replaceAll("_", " ")}${z.includes("/") ? ": " : ""}${zoneName(z).replace(/ time$/, "")}`}</option>)}
            </select>
          </label>
        )}
        {problem && <p role="alert" className="zone-problem">{problem}</p>}
        <div className="zone-actions">
          <button className="btn" type="button" disabled={!zone || busy} onClick={() => void submit()}>{busy ? "Saving..." : "Yes, that's right"}</button>
          {!choosing && <button className="btn btn-plain" type="button" onClick={() => setChoosing(true)}>No, choose another</button>}
        </div>
        <p>HomeSafe uses this to check on you at the right time. It doesn't read your location.</p>
      </main>
    </div>
  );
}
