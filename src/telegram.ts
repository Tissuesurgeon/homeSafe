import { useEffect } from "react";

type WebApp = {
  ready(): void; expand(): void; close(): void; initData?: string;
  disableVerticalSwipes?(): void; enableClosingConfirmation?(): void;
  setHeaderColor?(color: string): void; setBackgroundColor?(color: string): void;
};
const webApp = () => (window as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;

/** Call pages: hidden from search, full height, and hard to close by accident. */
export function useCallPage(color: string) {
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow, noarchive";
    // The page works without this. It only smooths things inside Telegram.
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.onload = () => {
      const app = webApp();
      if (!app?.initData) return;
      for (const step of [
        () => app.ready(), () => app.expand(), () => app.disableVerticalSwipes?.(), () => app.enableClosingConfirmation?.(),
      ]) try { step(); } catch { /* older Telegram */ }
      paint(color);
    };
    document.head.append(robots, script);
    return () => { robots.remove(); script.remove(); };
  }, []);
  useEffect(() => paint(color), [color]);
}

function paint(color: string) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  const app = webApp();
  if (app?.initData) try { app.setHeaderColor?.(color); app.setBackgroundColor?.(color); } catch { /* older Telegram */ }
}

/** Keeps the screen on while `on` is true. Returning to the page asks again. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: { release(): Promise<void> } | undefined;
    let done = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock?.request("screen");
        if (done) void got?.release(); else lock = got;
      } catch { /* low battery, or not supported */ }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => { done = true; document.removeEventListener("visibilitychange", ask); void lock?.release(); };
  }, [on]);
}
