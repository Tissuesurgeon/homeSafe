import { useEffect, useState, type ReactNode } from "react";

export const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME as string | undefined) ?? "homesafeee_bot";
export const BOT_URL = `https://t.me/${BOT_USERNAME}`;

export function Logo() {
  return (
    <a className="logo" href="/">
<img src="/favicon.svg" alt="" width="32" height="32" />
      HomeSafe
    </a>
  );
}

export function SiteLinks() {
  return (
    <nav className="site-links" aria-label="Site">
      <a href="/">Home</a><a href="/demo">Demo</a><a href="/privacy">Privacy</a>
      <a href="https://github.com/Tissuesurgeon/homeSafe">Source code</a>
    </nav>
  );
}

export function Safety() {
  return (
    <p className="safety">
      HomeSafe is not an emergency service. It needs Telegram and an internet connection. In an
      emergency, call your local emergency number.
    </p>
  );
}

/** The current time, refreshed every second. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function useTitle(title: string) {
  useEffect(() => { document.title = title; }, [title]);
}

export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="notice-page">
      <header className="bar"><Logo /></header>
      <main className="notice"><h1>{title}</h1>{children}</main>
      <footer className="foot"><Safety /></footer>
    </div>
  );
}
