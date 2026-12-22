import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { openMic, type Mic, type MicProblem } from "./audio";
import { sendPoint, useLocationSender } from "./position";
import { Notice, useNow, useTitle } from "./shared";
import { useAwake, useCallPage } from "./telegram";

const PROBLEMS: Record<MicProblem, string> = {
  blocked: "The microphone is blocked. Allow it in your phone's settings for Telegram, or open this page in your browser.",
  missing: "This phone has no microphone I can use.",
  unsupported: "This browser can't use the microphone. Open this page in your phone's browser.",
  failed: "The microphone didn't start. Another app may be using it. Try again.",
};
/** Sound waiting for a signal. Older pieces are dropped: now matters most. */
const MAX_WAITING = 30;

/** The traveller's page. It never makes a sound. */
export function Live({ token }: { token: string }) {
  const call = useQuery(api.live.mic, { token });
  const start = useMutation(api.live.start);
  const push = useMutation(api.live.push);
  const stop = useMutation(api.live.stop);
  const now = useNow();
  const mic = useRef<Mic | null>(null);
  const waiting = useRef<ArrayBuffer[]>([]);
  const sending = useRef(false);
  const lastPiece = useRef(0);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState(0);
  const [behind, setBehind] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useTitle("Live sound | HomeSafe");
  useCallPage(live ? "#0d0503" : "#a33a22");
  useAwake(live);

  // Only if they allowed it before. This page never asks.
  useLocationSender(live, useCallback((point) => sendPoint(api.live.locate, token, point), [token]), true);

  const close = useCallback((why: string | null) => {
    mic.current?.stop();
    mic.current = null;
    waiting.current = [];
    setLive(false);
    setLevel(0);
    setProblem(why);
  }, []);

  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (waiting.current.length) {
        const result = await push({ token, bytes: waiting.current.shift()! });
        setBehind(waiting.current.length > 4);
        if (result === "stop") { close("Sound has stopped. Tap to start it again."); break; }
      }
    } catch {
      close("Sound stopped because of a problem. Tap to start it again.");
    } finally {
      sending.current = false;
    }
  }, [close, push, token]);

  const begin = async () => {
    setBusy(true);
    setProblem(null);
    // The microphone first, straight from the tap, or phones refuse it.
    const opened = await openMic({
      piece: (bytes) => {
        lastPiece.current = Date.now();
        waiting.current.push(bytes);
        if (waiting.current.length > MAX_WAITING) waiting.current.shift();
        if (waiting.current.length > 4) setBehind(true);
        if (mic.current) void send();
      },
      level: setLevel,
      ended: () => close("Your phone switched the microphone off. Tap to start it again."),
    });
    if (typeof opened === "string") {
      setProblem(PROBLEMS[opened]);
    } else {
      try {
        if (await start({ token })) {
          mic.current = opened;
          lastPiece.current = Date.now();
          setLive(true);
        } else {
          opened.stop();
        }
      } catch {
        opened.stop();
        setProblem("That didn't reach HomeSafe. Check your connection and try again.");
      }
    }
    setBusy(false);
  };

  useEffect(() => () => mic.current?.stop(), []);
  useEffect(() => { if (call?.ended) close(null); }, [call?.ended, close]);
  // Phones pause a hidden page. Say so rather than pretend.
  useEffect(() => {
    if (live && now - lastPiece.current > 6_000) close("Sound stopped, maybe because the screen was off. Tap to start it again.");
  }, [live, now, close]);

  if (call === undefined) return <Notice title="Opening..."><p>This needs an internet connection.</p></Notice>;
  if (call === null) return <Notice title="This link has closed."><p>If you need help, call your local emergency number.</p></Notice>;
  const { contactName } = call;
  if (call.ended) return <Notice title="Sound is off."><p>Your trip has ended, and the sound has been deleted. You can close this page.</p></Notice>;

  if (live) {
    const heard = call.listenerAt !== undefined && now - call.listenerAt < 15_000;
    return (
      <main className="mic-live">
        <div role="status">
          <h1>{heard ? `${contactName} is listening` : `${contactName} can listen now`}</h1>
          <p>{behind ? "Weak signal. Sound is being sent when it can." : "Your phone will stay silent. Keep this page open."}</p>
        </div>
        <span className="mic-level" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0.03, level)})` }} /></span>
        <button className="btn mic-stop" type="button" onClick={() => { close(null); void stop({ token }); }}>Stop</button>
      </main>
    );
  }
  return (
    <main className="mic-start">
      <div>
        <h1>Let {contactName} hear what's happening</h1>
        <p>{contactName} can hear you, but you won't hear them. Your phone stays silent and the screen goes dark.</p>
        {problem && <p className="mic-problem" role="alert">{problem}</p>}
      </div>
      <button className="btn btn-light mic-go" type="button" disabled={busy} onClick={() => void begin()}>
        {busy ? "Starting..." : "Turn on my microphone"}
      </button>
      <p className="mic-small">
        Sound is deleted after about a minute. HomeSafe is not an emergency service. In an emergency, call your local emergency number.
      </p>
    </main>
  );
}
