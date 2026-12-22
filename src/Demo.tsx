import { useMutation, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { api } from "../convex/_generated/api";
import { DEMO_TRIP } from "../convex/config";
import { DEMO_CONTACT, DEMO_TRAVELLER, demoChats, demoConfirm, demoLive, type ChatMessage } from "../convex/lib/demoChat";
import { EXAMPLE_NOTE } from "../convex/lib/messages";
import { CallScreen, MicScreen } from "./CallScreens";
import { Phone, VoiceNote } from "./Phone";
import { SideVan } from "./Van";
import { BOT_URL, countdown, Logo, Safety, SiteLinks, useNow, useTitle } from "./shared";

type Action = "safe" | "more" | "help" | "ack" | "reached";
const wantsHelp = window.location.hash === "#help";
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
  // Pretend sound. Nothing is recorded, and `after` is how many of Sam's messages came first.
  const [sound, setSound] = useState<{ after: number; answered: boolean } | null>(null);
  const calling = status === "alerted" ? sound : null;
  const contactChat = calling
    ? [...chats.contact.slice(0, calling.after), { ...demoLive(), id: "live", at: 0 }, ...chats.contact.slice(calling.after)]
    : chats.contact;
  const onPage = (page: string) => {
    setProblem(null);
    if (page === "live") setSound({ after: chats.contact.length, answered: false });
    else if (calling) setSound({ ...calling, answered: true });
    else setProblem("Maya's microphone isn't on yet. Tap Let Sam listen on Maya's phone.");
  };
  const restart = () => { setSound(null); setProblem(null); setToken(null); };

  const begin = () => run(async () => {
    const next = await start({});
    if (next) { setSound(null); setToken(next); }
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
    (!token ? (wantsHelp ? "Tap Start trip on Maya's phone, then Send help now."
        : "Tap Start trip on Maya's phone. Then do nothing, and watch Sam's.")
      : !view ? "Starting the trip..."
      : status === "active" ? `Maya is travelling. HomeSafe checks in ${countdown(view.trip.dueAt! - now)}.`
      : status === "checking" ? `No answer yet. Sam is alerted in ${countdown(view.trip.graceUntil! - now)}.`
      : calling?.answered ? "Sam hears what's happening. In the real bot, this is Maya's microphone."
      : calling ? "Maya's phone is dark and silent. Answer on Sam's."
      : status === "alerted" && view.trip.alertKind === "help" ? "Sam knows. Tap Let Sam listen on Maya's phone."
      : status === "alerted" ? "Sam knows. Answer on either phone."
      : "The trip is over, and both of them know Maya is safe.");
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
          <h1>Watch what happens when Maya doesn't answer</h1>
          <div className={`demo-line${status === "alerted" ? " demo-line-loud" : ""}`}>
            <p role={problem ? "alert" : undefined}>
              {quietEnd ? "Maya answered in time, so Sam never heard a thing." : line}
            </p>
            {(status === "safe" || status === "alerted") && (
              <button className="btn btn-small" type="button" disabled={busy} onClick={restart}>
                Start again
              </button>
            )}
          </div>
        </div>
        <div className={`ride${status === "alerted" ? " ride-loud" : ""}`} aria-hidden="true">
          <span className="ride-bus" style={{ left: `calc(${progress} * (100% - 4.2rem))` }}><SideVan /></span>
          <ol><li>Leaves</li><li>Asks Maya</li><li>Asks again</li><li>Tells Sam</li></ol>
        </div>
        <div className={`phones${token ? "" : " phones-waiting"}`}>
          <Phone
            owner={DEMO_TRAVELLER} role="Travelling home"
            intro={<VoiceNote words={EXAMPLE_NOTE} />}
            messages={token ? [...confirm.map((m) => ({ ...m, buttons: undefined })), ...chats.traveller] : confirm}
            onTap={onTraveller} onPage={onPage} busy={busy}
            screen={calling && <MicScreen heard={calling.answered} onStop={() => setSound(null)} />}
          />
          <Phone
            owner={DEMO_CONTACT} role="Trusted contact" messages={contactChat}
            empty="Nothing yet. Sam doesn't know Maya is travelling."
            alarmed={status === "alerted"} onTap={onContact} onPage={onPage} busy={busy}
            screen={calling?.answered && <CallScreen answered onEnd={() => setSound(null)} />}
          />
        </div>
        <p className="demo-note">
          This runs the same trip rules as the real bot, with minutes shortened to seconds. It
          messages nobody and never uses your microphone. To see the other kind of alert, tap Send
          help now while Maya is travelling.
        </p>
      </main>
      <footer className="foot"><SiteLinks /><Safety /></footer>
    </div>
  );
}
