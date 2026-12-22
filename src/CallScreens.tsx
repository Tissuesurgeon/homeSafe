import { DEMO_CONTACT, DEMO_TRAVELLER } from "../convex/lib/demoChat";

/** Small copies of the two live sound pages, for the demo and the landing page. */
export function MicScreen({ heard, onStop }: { heard: boolean; onStop?: () => void }) {
  return (
    <div className="screen screen-mic">
      <div>
        <p className="screen-title">{heard ? `${DEMO_CONTACT} is listening` : `${DEMO_CONTACT} can listen now`}</p>
        <p>Your phone will stay silent. Keep this page open.</p>
      </div>
      <span className="wave" aria-hidden="true">{WAVE.map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${(i % 7) * -0.17}s` }} />)}</span>
      {onStop ? <button className="screen-btn" type="button" onClick={onStop}>Stop</button> : <span className="screen-btn" aria-hidden="true">Stop</span>}
    </div>
  );
}

export function CallScreen({ answered, onEnd }: { answered: boolean; onEnd?: () => void }) {
  return (
    <div className="screen screen-call">
      <div className={`caller${answered ? "" : " caller-ringing"}`} aria-hidden="true"><span /><b>{DEMO_TRAVELLER[0]}</b></div>
      <div>
        <p className="screen-title">{answered ? DEMO_TRAVELLER : `${DEMO_TRAVELLER} is calling`}</p>
        <p>{answered ? "You're hearing them live. They can't hear you." : "They're letting you hear what's happening."}</p>
      </div>
      {answered && <span className="wave" aria-hidden="true">{WAVE.map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${(i % 7) * -0.17}s` }} />)}</span>}
      {onEnd ? <button className="screen-btn" type="button" onClick={onEnd}>Close</button> : <span className="screen-btn screen-answer" aria-hidden="true">Answer</span>}
    </div>
  );
}

const WAVE = [22, 40, 64, 35, 80, 52, 95, 44, 70, 30, 58, 86, 42, 26, 50, 74, 36, 54, 24];
