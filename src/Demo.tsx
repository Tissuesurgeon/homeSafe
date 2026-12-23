import { useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { DEMO_TRIP } from "../convex/config";
import { DEMO_CONTACT, DEMO_TRAVELLER, DEMO_LENGTH, demoAlertIn, demoChats, demoConfirm, demoLive, type ChatMessage } from "../convex/lib/demoChat";
import { EXAMPLE_NOTE } from "../convex/lib/messages";
import { CallScreen, MicScreen, PlaceScreen } from "./CallScreens";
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
  const clock = useNow();

  const confirm = useMemo<ChatMessage[]>(() => {
    const at = Date.now();
    return [{ ...demoConfirm(at, DEMO_TRIP), id: "confirm", at }];
  }, []);
  // A visitor's clock can be wrong. The trip runs on the server's.
  const startedAt = view?.events[0]?.at;
  const skew = useMemo(() => (startedAt ? startedAt - Date.now() : 0), [startedAt]);
  const now = clock + skew;
  // Pretend location. Nothing is read from the visitor's phone.
  const [place, setPlace] = useState<{ at: number; open: boolean } | null>(null);
  const chats = view ? demoChats(view.trip, view.events, zone, place?.at) : { traveller: [], contact: [] };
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
    if (page === "location") setPlace({ at: Date.now() + skew, open: true });
    else if (page === "live") setSound({ after: chats.contact.length, answered: false });
    else if (calling) setSound({ ...calling, answered: true });
    else setProblem("Maya's microphone isn't on yet. Tap \"Let Sam listen\" on Maya's phone.");
  };
  const restart = () => { setSound(null); setPlace(null); setProblem(null); setToken(null); };

  const begin = () => run(async () => {
    const next = await start({});
    if (next) { setSound(null); setPlace(null); setToken(next); }
    else setProblem("Lots of people are trying the demo. Wait a minute, then try again.");
  });
  const onTraveller = (action: string) => {
    if (action === "start") void begin();
    else if (token && ["safe", "more", "help"].includes(action)) void run(() => tap({ token, action: action as Action }));
    else setProblem("To begin the demo, tap \"Start trip\".");
  };
  const onContact = (action: string) => {
    if (token) void run(() => tap({ token, action: action as Action }));
  };

  // The page goes back to the chat by itself, so it can't hide the check-in.
  useEffect(() => {
    if (!place?.open) return;
    const id = setTimeout(() => setPlace((p) => p && { ...p, open: false }), 4_000);
    return () => clearTimeout(id);
  }, [place?.open]);
  // On a small screen the alert would arrive out of sight.
  const samsPhone = useRef<HTMLDivElement>(null);
  const alerted = status === "alerted";
  useEffect(() => {
    if (!alerted || !samsPhone.current) return;
    const box = samsPhone.current.getBoundingClientRect();
    if (box.bottom <= window.innerHeight) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollBy({ top: Math.min(box.top - 12, box.bottom - window.innerHeight + 12), behavior: smooth ? "smooth" : "auto" });
  }, [alerted]);

  const line =
    problem ??
    (!token ? (wantsHelp ? "Tap \"Start trip\" on Maya's phone, then tap \"Send help now\"."
        : "Tap \"Start trip\" on Maya's phone. Then wait, and watch Sam's phone.")
      : !view ? "Starting the trip..."
      : status === "active" && !place ? `Tap "Allow my location" on Maya's phone, or just wait. HomeSafe will check on Maya in ${countdown(view.trip.dueAt! - now)}.`
      : status === "active" ? `Maya is travelling. HomeSafe will check on Maya in ${countdown(view.trip.dueAt! - now)}.`
      : status === "checking" ? `Maya hasn't answered yet. HomeSafe will alert Sam in ${countdown(view.trip.graceUntil! - now)}.`
      : calling?.answered ? "Sam can hear what's happening around Maya. This demo doesn't play any real sound."
      : calling ? "Maya's phone is dark and silent. Now tap the answer button on Sam's phone."
      : status === "alerted" && view.trip.alertKind === "help" ? "Sam has been alerted. Now tap \"Let Sam listen\" on Maya's phone."
      : status === "alerted" ? "Sam has been alerted. Tap a button on either phone to continue."
      : "The trip is over. Maya and Sam both know that Maya is safe.");
  // How far through the 30 seconds this trip is. More time moves the bus back.
  const left = view ? Math.min(demoAlertIn(view.trip, now), DEMO_LENGTH) : DEMO_LENGTH;
  const progress = Math.min(1, Math.max(0, 1 - left / DEMO_LENGTH));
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
              {quietEnd ? "Maya answered in time, so Sam didn't get a message." : line}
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
        <div className={`phones${!view || status === "active" || status === "checking" ? " phones-waiting" : ""}`}>
          <Phone
            owner={DEMO_TRAVELLER} role="Travelling home"
            intro={<VoiceNote words={EXAMPLE_NOTE} />}
            messages={token ? [...confirm.map((m) => ({ ...m, buttons: undefined })), ...chats.traveller] : confirm}
            onTap={onTraveller} onPage={onPage} busy={busy}
            screen={calling ? <MicScreen heard={calling.answered} onStop={() => setSound(null)} />
              : status === "active" && place?.open && <PlaceScreen onClose={() => setPlace({ ...place, open: false })} />}
          />
          <div className="phone-spot" ref={samsPhone}><Phone
            owner={DEMO_CONTACT} role="Trusted contact" messages={contactChat}
            empty={view && (status === "active" || status === "checking") ? (
              <><p>No messages yet. If Maya doesn't answer, Sam will be alerted in</p><p className="chat-count">{countdown(left)}</p></>
            ) : <p>{status === "safe" ? "No messages. Maya got home, so Sam wasn't disturbed." : "No messages yet. Sam doesn't know that Maya is travelling."}</p>}
            alarmed={status === "alerted"} onTap={onContact} onPage={onPage} busy={busy}
            screen={calling?.answered && <CallScreen answered onEnd={() => setSound(null)} />}
          /></div>
        </div>
        <p className="demo-note">
          This demo follows the same rules as the real bot, but it counts in seconds instead of
          minutes. It doesn't send any messages, and it never uses your location or microphone. To see the other kind of
          alert, tap "Send help now" while Maya is travelling.
        </p>
      </main>
      <footer className="foot"><SiteLinks /><Safety /></footer>
    </div>
  );
}
