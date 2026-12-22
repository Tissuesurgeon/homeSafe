import type { ReactNode } from "react";

/** The back of a trotro, with a slogan painted on the glass as real ones have. */
export function Trotro({ slogan, children, plate = "HOME-26" }: { slogan: ReactNode; children?: ReactNode; plate?: string }) {
  return (
    <div className="trotro">
      <div className="trotro-ride">
        <Luggage />
        <div className="shell">
          <div className="glass">{slogan}</div>
          <div className="tailgate">
            <span className="lamp" aria-hidden="true"><i /><i /><i /></span>
            <div className="tailgate-in">{children}</div>
            <span className="lamp" aria-hidden="true"><i /><i /><i /></span>
          </div>
        </div>
        <div className="bumper" aria-hidden="true"><span className="plate">{plate}</span></div>
      </div>
      <div className="wheels" aria-hidden="true"><i /><i /></div>
    </div>
  );
}

function Luggage() {
  return (
    <svg className="luggage" viewBox="0 0 800 120" aria-hidden="true">
      {/* A tied bale, a suitcase, gallons, a basin of plantain and a sack */}
      <path d="M62 108c-10-44 8-72 58-72s74 26 62 72z" fill="#fff" />
      <path d="M58 82h128M121 36v72" stroke="#a5d3ec" strokeWidth="7" />
      <rect x="204" y="44" width="142" height="64" rx="9" fill="#7e2917" />
      <path d="M250 44V31h50v13M232 44v64M318 44v64" stroke="#34130b" strokeWidth="7" fill="none" />
      <path d="M364 108V52l15-15h33l13 13v58z" fill="#fff" /><path d="M379 56h24" stroke="#a5d3ec" strokeWidth="8" strokeLinecap="round" />
      <path d="M432 108V52l15-15h33l13 13v58z" fill="#a5d3ec" /><path d="M447 56h24" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
      <path d="M512 66c4-34 30-50 44-46-6 10-6 22 0 32 6-26 26-38 42-32-8 10-8 22-4 32 10-16 28-20 40-12-10 6-14 16-14 26z" fill="#5d8a3a" />
      <path d="M502 64h138l-18 44H520z" fill="#fff" /><path d="M502 64h138" stroke="#7fb9d8" strokeWidth="8" strokeLinecap="round" />
      <path d="M662 108c-12-26-6-58 18-66l-8-14h50l-8 14c26 10 32 40 20 66z" fill="#c9694f" /><path d="M680 42h36" stroke="#34130b" strokeWidth="6" />
      <path d="M22 112h756M40 112V86M760 112V86M22 90h36M742 90h36" stroke="#34130b" strokeWidth="9" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** A street at night. One house has its light on. */
export function NightStreet() {
  return (
    <svg className="street" viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g fill="#7e2917">
        <path d="M0 300V170l90-46 90 46v130zM180 300v-96h150v96zM1230 300V160l105-54 105 54v140zM1090 300v-86h140v86z" />
        <path d="M470 300V120h14v180zM440 138h74v8h-74zM448 160h58v7h-58z" />
        <path d="M1010 300c4-70 2-110-6-150h12c10 44 12 90 10 150z" /><path d="M1008 152c-30-26-62-22-78 0 26-8 50-4 78 0-34 2-54 22-54 46 18-22 34-36 54-46 6 20 22 34 46 36-10-18-26-30-46-36 24-18 58-14 74 6-10-30-44-40-74-6z" />
      </g>
      <path d="M477 142C360 176 270 176 180 160M477 142c170 50 340 44 560 20" stroke="#7e2917" strokeWidth="3" fill="none" />
      <path d="M570 300V168l150-78 150 78v132z" fill="#c9694f" /><path d="m546 180 174-92 174 92" stroke="#fff" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M676 300v-84h60v84z" fill="#34130b" /><rect className="lit" x="764" y="206" width="72" height="54" rx="4" fill="#cfeafa" />
      <path d="M800 206v54M764 233h72" stroke="#c9694f" strokeWidth="5" />
      <g fill="#34130b"><rect x="60" y="206" width="44" height="36" /><rect x="222" y="232" width="40" height="30" /><rect x="1300" y="196" width="50" height="38" /><rect x="1130" y="240" width="40" height="28" /></g>
    </svg>
  );
}

/** A trotro from above, for driving down the page. */
export const TopTrotro = () => (
  <svg className="top-trotro" viewBox="0 0 48 92" aria-hidden="true">
    <rect x="2" y="2" width="44" height="88" rx="12" fill="#a33a22" /><path d="M8 72h32l-4 11H12z" fill="#cfeafa" />
    <rect x="8" y="10" width="32" height="54" rx="4" fill="#7e2917" /><rect x="12" y="14" width="13" height="18" rx="2" fill="#fff" />
    <rect x="27" y="14" width="9" height="26" rx="2" fill="#a5d3ec" /><rect x="12" y="35" width="13" height="23" rx="2" fill="#c9694f" />
  </svg>
);

/** A trotro from the side, for the demo's road. */
export const SideTrotro = () => (
  <svg viewBox="0 0 120 66" aria-hidden="true">
    <path d="M22 10h20v-6h18v6M66 10V1h22v9" fill="#fff" stroke="#34130b" strokeWidth="2.5" />
    <path d="M4 54V20a10 10 0 0 1 10-10h74c8 0 12 4 16 12l6 12c5 2 7 5 7 10v10z" fill="#a33a22" />
    <path d="M12 18h20v15H12zM37 18h20v15H37zM62 18h20v15H62zM87 18c6 0 9 4 13 15H87z" fill="#cfeafa" />
    <path d="M6 41h108" stroke="#fff" strokeWidth="4" /><g fill="#34130b" stroke="#fff" strokeWidth="3"><circle cx="28" cy="54" r="10" /><circle cx="92" cy="54" r="10" /></g>
  </svg>
);
