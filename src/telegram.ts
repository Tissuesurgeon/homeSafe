import { useEffect } from "react";

type LocationManager = {
  isInited: boolean; isLocationAvailable: boolean; isAccessRequested: boolean; isAccessGranted: boolean;
  init(done?: () => void): void; openSettings(): void;
  getLocation(done: (at: { latitude: number; longitude: number } | null) => void): void;
};
type WebApp = {
  ready(): void; expand(): void; close(): void; initData?: string;
  disableVerticalSwipes?(): void; enableClosingConfirmation?(): void;
  isVersionAtLeast?(version: string): boolean;
  LocationManager?: LocationManager;
  setHeaderColor?(color: string): void; setBackgroundColor?(color: string): void;
};
const webApp = () => (window as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;

let loaded: () => void;
/** Settles once Telegram's script has loaded, or clearly isn't going to. */
const scriptLoaded = new Promise<void>((resolve) => { loaded = resolve; });

/** Telegram's own way to read the location, or null in a normal browser or an older app. */
export async function telegramLocation(): Promise<LocationManager | null> {
  await Promise.race([scriptLoaded, new Promise((r) => setTimeout(r, 4_000))]);
  const app = webApp();
  const manager = app?.initData && app.isVersionAtLeast?.("8.0") ? app.LocationManager : undefined;
  if (!manager) return null;
  if (!manager.isInited) {
    await Promise.race([
      new Promise<void>((r) => { try { manager.init(r); } catch { r(); } }),
      new Promise((r) => setTimeout(r, 4_000)),
    ]);
  }
  return manager.isInited ? manager : null;
}

/** Closes the page if it was opened inside Telegram. */
export function closePage(): boolean {
  const app = webApp();
  if (!app?.initData) return false;
  app.close();
  return true;
}

/** Call pages are also hard to close by accident. */
export const useCallPage = (color: string) => useTelegramPage(color, true);

/** Pages opened from the bot: hidden from search, and full height. */
export function useTelegramPage(color: string, guard = false) {
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow, noarchive";
    // The page works without this. It only smooths things inside Telegram.
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.onerror = () => loaded();
    script.onload = () => {
      loaded();
      const app = webApp();
      if (!app?.initData) return;
      for (const step of [
        () => app.ready(), () => app.expand(), () => app.disableVerticalSwipes?.(), () => { if (guard) app.enableClosingConfirmation?.(); },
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
