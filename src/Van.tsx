import type { ReactNode } from "react";

/** The back of a van, with a slogan painted on the glass. */
export function Van({ slogan, children, plate = "HOME-26" }: { slogan: ReactNode; children?: ReactNode; plate?: string }) {
  return (
    <div className="van">
      <div className="van-ride">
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
      {/* A duffel bag, two suitcases, a flat case with a box on top, and a backpack */}
      <path d="M92 58c0-26 66-26 66 0" stroke="#34130b" strokeWidth="7" fill="none" />
      <rect x="52" y="54" width="146" height="54" rx="26" fill="#fff" /><path d="M88 54v54M162 54v54" stroke="#a5d3ec" strokeWidth="9" />
      <rect x="216" y="44" width="142" height="64" rx="9" fill="#7e2917" />
      <path d="M262 44V31h50v13M244 44v64M330 44v64" stroke="#34130b" strokeWidth="7" fill="none" />
      <path d="M394 40V28h30v12" stroke="#34130b" strokeWidth="6" fill="none" />
      <rect x="374" y="38" width="70" height="70" rx="10" fill="#a5d3ec" /><path d="M392 52v42M409 52v42M426 52v42" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <rect x="462" y="66" width="150" height="42" rx="8" fill="#fff" /><path d="M518 66V56h38v10" stroke="#34130b" strokeWidth="6" fill="none" /><path d="M462 87h150" stroke="#a5d3ec" strokeWidth="6" />
      <path d="M668 38c0-20 40-20 40 0" stroke="#34130b" strokeWidth="6" fill="none" />
      <path d="M640 108V62a28 28 0 0 1 28-28h40a28 28 0 0 1 28 28v46z" fill="#c9694f" />
      <rect x="656" y="72" width="64" height="36" rx="8" fill="#7e2917" /><path d="M656 86h64" stroke="#c9694f" strokeWidth="4" />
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
        <path d="M1002 300v-70h14v70z" /><path d="M1009 118c30 0 46 22 42 46 20 12 20 50-6 60-20 10-52 10-72 0-26-10-26-48-6-60-4-24 12-46 42-46z" />
      </g>
      <path d="M477 142C360 176 270 176 180 160M477 142c170 50 340 44 560 20" stroke="#7e2917" strokeWidth="3" fill="none" />
      <path d="M570 300V168l150-78 150 78v132z" fill="#c9694f" /><path d="m546 180 174-92 174 92" stroke="#fff" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M676 300v-84h60v84z" fill="#34130b" /><rect className="lit" x="764" y="206" width="72" height="54" rx="4" fill="#cfeafa" />
      <path d="M800 206v54M764 233h72" stroke="#c9694f" strokeWidth="5" />
      <g fill="#34130b"><rect x="60" y="206" width="44" height="36" /><rect x="222" y="232" width="40" height="30" /><rect x="1300" y="196" width="50" height="38" /><rect x="1130" y="240" width="40" height="28" /></g>
    </svg>
  );
}

/** A van from above, for driving down the page. */
export const TopVan = () => (
  <svg className="top-van" viewBox="0 0 48 92" aria-hidden="true">
    <rect x="2" y="2" width="44" height="88" rx="12" fill="#a33a22" /><path d="M8 72h32l-4 11H12z" fill="#cfeafa" />
    <rect x="8" y="10" width="32" height="54" rx="4" fill="#7e2917" /><rect x="12" y="14" width="13" height="18" rx="2" fill="#fff" />
    <rect x="27" y="14" width="9" height="26" rx="2" fill="#a5d3ec" /><rect x="12" y="35" width="13" height="23" rx="2" fill="#c9694f" />
  </svg>
);

/** A van from the side, for the demo's road. */
export const SideVan = () => (
  <svg viewBox="0 0 120 66" aria-hidden="true">
    <path d="M22 10h20v-6h18v6M66 10V1h22v9" fill="#fff" stroke="#34130b" strokeWidth="2.5" />
    <path d="M4 54V20a10 10 0 0 1 10-10h74c8 0 12 4 16 12l6 12c5 2 7 5 7 10v10z" fill="#a33a22" />
    <path d="M12 18h20v15H12zM37 18h20v15H37zM62 18h20v15H62zM87 18c6 0 9 4 13 15H87z" fill="#cfeafa" />
    <path d="M6 41h108" stroke="#fff" strokeWidth="4" /><g fill="#34130b" stroke="#fff" strokeWidth="3"><circle cx="28" cy="54" r="10" /><circle cx="92" cy="54" r="10" /></g>
  </svg>
);
