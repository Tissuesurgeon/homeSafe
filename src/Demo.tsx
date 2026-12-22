import { useMutation, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { api } from "../convex/_generated/api";
import { DEMO_TRIP } from "../convex/config";
import { demoChats, demoConfirm, type ChatMessage } from "../convex/lib/demoChat";
import { Phone, VoiceNote } from "./Phone";
import { SideTrotro } from "./Trotro";
import { BOT_URL, countdown, Logo, Safety, useNow, useTitle } from "./shared";

type Action = "safe" | "more" | "help" | "ack" | "reached";
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function Demo() {
  useTitle("Watch an alert happen | HomeSafe");
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const start = useMutation(api.demo.start);
  const tap = useMutation(api.demo.tap);
  const view = useQuery(api.demo.view, token ? { token } : "skip");
  const now = useNow();

  const confirm = useMemo<ChatMessage[]>(() => {
    const at = Date.now();
    return [{ ...demoConfirm(at, DEMO_TRIP), id: "confirm", at }];
  }, []);
  const chats = view ? demoChats(view.trip, view.events, zone) : { traveller: [], contact: [] };
  const status = view?.trip.status;

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch {
      setProblem("That didn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  const begin = () => run(async () => {
    const next = await start({});
    if (next) setToken(next);
    else setProblem("Lots of people are trying the demo. Wait a minute, then try again.");
  });
  const onTraveller = (action: string) => {
    if (action === "start") void begin();
    else if (token && ["safe", "more", "help"].includes(action)) void run(() => tap({ token, action: action as Action }));
    else setProblem("In this demo, tap Start trip.");
  };
  const onContact = (action: string) => {
    if (token) void run(() => tap({ token, action: action as Action }));
  };

  const line =
    problem ??
    (!token ? "Tap Start trip on Ama's phone. Then do nothing, and watch Kofi's."
      : !view ? "Starting the trip..."
      : status === "active" ? `Ama is travelling. HomeSafe checks on her in ${countdown(view.trip.dueAt! - now)}.`
      : status === "checking" ? `No answer yet. Kofi is alerted in ${countdown(view.trip.graceUntil! - now)}.`
      : status === "alerted" ? "Kofi knows. Answer on either phone."
      : "The trip is over, and both of them know Ama is safe.");
  // How far through the 30 seconds this trip is. More time moves the bus back.
  const left = !view ? 30_000
    : status === "active" ? view.trip.dueAt! - now + 20_000
    : status === "checking" ? view.trip.graceUntil! - now : 0;
  const progress = Math.min(1, Math.max(0, 1 - left / 30_000));
  const quietEnd = status === "safe" && chats.contact.length === 0;

  return (
    <div className="demo">
      <header className="bar">
        <Logo />
        <a className="bar-link" href={BOT_URL}>Use the real bot</a>
      </header>
      <main className="demo-main">
        <div className="demo-top">
          <h1>Watch what happens when Ama doesn't answer</h1>
          <div className={`demo-line${status === "alerted" ? " demo-line-loud" : ""}`}>
            <p role={problem ? "alert" : undefined}>
              {quietEnd ? "Ama answered in time, so Kofi never heard a thing." : line}
            </p>
            {(status === "safe" || status === "alerted") && (
              <button className="btn btn-small" type="button" disabled={busy} onClick={() => setToken(null)}>
                Start again
              </button>
            )}
          </div>
        </div>
        <div className={`ride${status === "alerted" ? " ride-loud" : ""}`} aria-hidden="true">
          <span className="ride-bus" style={{ left: `calc(${progress} * (100% - 4.2rem))` }}><SideTrotro /></span>
          <ol><li>Osu</li><li>Asks Ama</li><li>Asks again</li><li>Tells Kofi</li></ol>
        </div>
        <div className={`phones${token ? "" : " phones-waiting"}`}>
          <Phone
            owner="Ama" role="Travelling home"
            intro={<VoiceNote words="Leaving Osu in a blue Corolla, going to Madina, home by 9." />}
            messages={token ? [...confirm.map((m) => ({ ...m, buttons: undefined })), ...chats.traveller] : confirm}
            onTap={onTraveller} busy={busy}
          />
          <Phone
            owner="Kofi" role="Her trusted contact" messages={chats.contact}
            empty="Nothing yet. Kofi doesn't know Ama is travelling."
            alarmed={status === "alerted"} onTap={onContact} busy={busy}
          />
        </div>
        <p className="demo-note">
          This runs the same trip rules as the real bot, with minutes shortened to seconds. It
          messages nobody.
        </p>
      </main>
      <footer className="foot"><Safety /></footer>
    </div>
  );
}
