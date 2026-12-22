import { useEffect, useRef, type ReactNode } from "react";
import type { ChatMessage } from "../convex/lib/demoChat";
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
  empty?: string;
  alarmed?: boolean;
  busy?: boolean;
  onTap?: (action: string) => void;
};

export function Phone({ owner, role, messages, intro, empty, alarmed, busy, onTap }: Props) {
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
      <div className="chat" ref={log} role="log" aria-live="polite" tabIndex={0} aria-label={`Messages on ${owner}'s phone`}>
        {intro}
        {!intro && count === 0 && <p className="chat-empty">{empty}</p>}
        {messages.map((m, i) => (
          <div className="msg" key={m.id}>
            <Bubble message={m} />
            {/* As in Telegram, only the newest message can still be answered. */}
            {i === count - 1 && m.buttons?.map((row, r) => (
              <div className="keys" key={r}>
                {row.map((b) => {
                  const look = `key${b.style ? ` key-${b.style}` : ""}`;
                  if ("page" in b) return null; // live sound isn't part of the demo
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
          </div>
        ))}
      </div>
    </section>
  );
}

const WAVE = [5, 9, 14, 8, 17, 12, 20, 10, 15, 7, 13, 18, 9, 6, 11, 16, 8, 12, 5, 9];

export function VoiceNote({ words }: { words: string }) {
  return (
    <div className="voice">
      <svg viewBox="0 0 132 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="currentColor" />
        <path d="M9.5 7v10l7.5-5z" className="voice-play" />
        {WAVE.map((h, i) => (
          <rect key={i} x={32 + i * 5} y={12 - h / 2} width="2.5" height={h} rx="1.25" fill="currentColor" />
        ))}
      </svg>
      <p><span className="sr">Voice note: </span>"{words}"</p>
    </div>
  );
}
