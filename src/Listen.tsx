import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { formatAge } from "../convex/lib/time";
import { openSpeaker } from "./audio";
import { Notice, useNow, useTitle } from "./shared";
import { useAwake, useCallPage } from "./telegram";

const ago = (ms: number) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} seconds ago` : formatAge(ms));

/** The contact's page: an incoming call that can only be listened to. */
export function Listen({ token }: { token: string }) {
  const call = useQuery(api.live.listen, { token });
  const heard = useMutation(api.live.heard);
  const now = useNow();
  const speaker = useRef<ReturnType<typeof openSpeaker> | null>(null);
  const played = useRef(-1);
  const [answered, setAnswered] = useState(false);
  const [after, setAfter] = useState<number | null>(null);
  const [arrivedAt, setArrivedAt] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const pieces = useQuery(api.live.pieces, answered ? { token, after } : "skip");
  useTitle(call ? `${call.name} | HomeSafe` : "Live sound | HomeSafe");
  useCallPage("#a33a22");
  useAwake(answered && !call?.ended);

  useEffect(() => {
    const fresh = pieces?.filter((p) => p.seq > played.current) ?? [];
    if (!fresh.length || !speaker.current) return;
    for (const p of fresh) setLevel(speaker.current.play(p.bytes));
    played.current = fresh.at(-1)!.seq;
    setAfter(played.current);
    setArrivedAt(Date.now());
  }, [pieces]);

  // Tells the traveller someone is there, and stops the buzzing.
  const listening = answered && Boolean(call) && !call?.ended;
  useEffect(() => {
    if (!listening) return;
    const beat = () => { if (document.visibilityState === "visible") void heard({ token }).catch(() => {}); };
    beat();
    const id = setInterval(beat, 5_000);
    return () => clearInterval(id);
  }, [listening, heard, token]);
  useEffect(() => { if (call?.ended) { speaker.current?.close(); speaker.current = null; } }, [call?.ended]);
  useEffect(() => () => { speaker.current?.close(); speaker.current = null; }, []);

  if (call === undefined) return <Notice title="Connecting..."><p>This needs an internet connection.</p></Notice>;
  if (call === null) return <Notice title="This link has closed."><p>If you're worried about someone, call them now.</p></Notice>;
  const { name } = call;
  if (call.ended) {
    return (
      <Notice title={call.safe ? `${name} is safe.` : "The call has ended."}>
        <p>The sound has been deleted. You can close this page.</p>
      </Notice>
    );
  }

  const answer = () => {
    speaker.current ??= openSpeaker();
    setAnswered(true);
  };
  const hearing = arrivedAt !== null && now - arrivedAt < 5_000;
  const lastHeard = arrivedAt ?? call.lastSoundAt;
  const line = call.stopped ? `${name} turned the sound off.`
    : !call.startedAt ? `${name} hasn't turned on their microphone yet.`
    : !answered ? "They're letting you hear what's happening."
    : hearing ? "You're hearing them live. They can't hear you."
    : lastHeard ? `Sound stopped ${ago(now - lastHeard)}. Their signal or screen may be off. Keep listening.`
    : "Connecting...";
  const ringing = !answered && Boolean(call.startedAt) && !call.stopped;

  return (
    <main className="call">
      <div className={`caller${ringing ? " caller-ringing" : ""}`} aria-hidden="true">
        <span style={answered ? { transform: `scale(${1 + (hearing ? level : 0) * 0.5})` } : undefined} />
        <b>{[...name][0]}</b>
      </div>
      <div role="status">
        <h1>{answered ? name : ringing ? `${name} is calling` : name}</h1>
        <p>{line}</p>
      </div>
      {!answered && <button className="btn call-answer" type="button" onClick={answer}>{ringing ? "Answer" : "Listen when it starts"}</button>}
      <dl className="call-facts">
        {(call.from || call.to) && <div><dt>Trip</dt><dd>{[call.from, call.to].filter(Boolean).join(" to ")}</dd></div>}
        {call.vehicle && <div><dt>In</dt><dd>{call.vehicle}</dd></div>}
        {call.lastLocation && (
          <div>
            <dt>Last location, {formatAge(now - call.lastLocation.at)}</dt>
            <dd><a href={`https://maps.google.com/?q=${call.lastLocation.lat},${call.lastLocation.lng}`} target="_blank" rel="noreferrer">Open in Maps</a></dd>
          </div>
        )}
      </dl>
      <p className="call-small">
        A ringing phone could put {name} at risk. If you think they're in danger in Ghana, <a href="tel:112">call 112</a>.
      </p>
    </main>
  );
}
