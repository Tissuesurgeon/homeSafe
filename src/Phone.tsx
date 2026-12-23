import { useEffect, useRef, type ReactNode } from "react";
import { DEMO_TRAVELLER, type ChatMessage } from "../convex/lib/demoChat";
import type { Message } from "../convex/lib/messages";

/** One bot message, drawn from the same parts Telegram gets. */
export function Bubble({ message: m }: { message: Message }) {
  return (
    <div className="bubble">
      {m.title && <p className="bubble-title">{m.title}</p>}
      {m.body && <p>{m.body}</p>}
      {m.card && m.card.length > 0 && (
        <dl className="bubble-card">
          {m.card.map((r) => <div key={r.label}><dt>{r.label}: </dt><dd>{r.value}</dd></div>)}
        </dl>
      )}
      {m.note && <p className="bubble-note">{m.note}</p>}
    </div>
  );
}

type Props = {
  owner: string;
  role: string;
  messages: ChatMessage[];
  /** Shown before the messages, such as the traveller's voice note. */
  intro?: ReactNode;
  empty?: ReactNode;
  alarmed?: boolean;
  busy?: boolean;
  onTap?: (action: string) => void;
  /** Opens one of the live sound pages: "live" or "listen". */
  onPage?: (page: string) => void;
  /** One line under the chat, about what happens next. */
  foot?: ReactNode;
  /** Covers the chat, as a page opened from Telegram does. */
  screen?: ReactNode;
};

export function Phone({ owner, role, messages, intro, empty, alarmed, busy, onTap, onPage, foot, screen }: Props) {
  const log = useRef<HTMLDivElement>(null);
  const count = messages.length;
  useEffect(() => {
    // Scroll inside the phone only. The page itself never moves.
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Aim for the start of the newest message, so its words are never cut off.
    const newest = log.current?.querySelector<HTMLElement>(".msg:last-child");
    if (newest) log.current?.scrollTo({ top: newest.offsetTop - 12, behavior: smooth ? "smooth" : "auto" });
  }, [count]);

  return (
    <section className={`phone${alarmed ? " phone-alarmed" : ""}`} aria-label={`${owner}'s phone`}>
      <header className="phone-head">
        <strong>{owner}'s phone</strong>
        <span>{role}</span>
      </header>
      {screen}
      <div className="chat" hidden={Boolean(screen)} ref={log} role="log" aria-live="polite" tabIndex={0} aria-label={`Messages on ${owner}'s phone`}>
        {intro}
        {!intro && count === 0 && <div className="chat-empty">{empty}</div>}
        {messages.map((m, i) => (
          <div className="msg" key={m.id}>
            <Bubble message={m} />
            {/* As in Telegram, only the newest message can still be answered. */}
            {i === count - 1 && m.buttons?.map((row, r) => (
              <div className="keys" key={r}>
                {row.map((b) => {
                  const look = `key${b.style ? ` key-${b.style}` : ""}`;
                  if ("page" in b) {
                    return <button key={b.text} className={look} type="button" disabled={!onPage} onClick={() => onPage?.(b.page)}>{b.text}</button>;
                  }
                  return "url" in b ? (
                    <a key={b.text} className={look} href={b.url} target="_blank" rel="noreferrer">{b.text}</a>
                  ) : (
                    <button key={b.text} className={look} type="button" disabled={!onTap || busy} onClick={() => onTap?.(b.data.split(":")[1])}>
                      {b.text}
                    </button>
                  );
                })}
              </div>
            ))}
            {m.voice && <VoiceNote words={m.voice} from={DEMO_TRAVELLER} />}
          </div>
        ))}
      </div>
      {foot && !screen && <p className="phone-foot">{foot}</p>}
    </section>
  );
}

const WAVE = [5, 9, 14, 8, 17, 12, 20, 10, 15, 7, 13, 18, 9, 6, 11, 16, 8, 12, 5, 9];

/** `from` is set on the contact's phone, where the note arrives from someone else. */
export function VoiceNote({ words, from }: { words: string; from?: string }) {
  return (
    <div className={`voice${from ? " voice-in" : ""}`}>
      {from && <p className="voice-from">{from}'s voice note</p>}
      <svg viewBox="0 0 132 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="currentColor" />
        <path d="M9.5 7v10l7.5-5z" className="voice-play" />
        {WAVE.map((h, i) => (
          <rect key={i} x={32 + i * 5} y={12 - h / 2} width="2.5" height={h} rx="1.25" fill="currentColor" />
        ))}
      </svg>
      <p>{!from && <span className="sr">Voice note: </span>}"{words}"</p>
    </div>
  );
}
