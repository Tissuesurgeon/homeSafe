import { ConvexHttpClient } from "convex/browser";
import type { FunctionReference } from "convex/server";
import { useEffect, useRef, useState } from "react";
import { telegramLocation } from "./telegram";

export type LocationProblem = "blocked" | "off" | "slow" | "unsupported" | "offline";
export type Point = { lat: number; lng: number; age: number };
type Result = "ok" | "skipped" | "stop";
const EVERY = 15_000;

/** Whether reading the location now would show no question. */
export async function locationAllowed(): Promise<boolean> {
  const telegram = await telegramLocation();
  if (telegram?.isLocationAvailable) return telegram.isAccessGranted;
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false;
  }
}

/** Reads the position once. The first time, the phone asks for permission. */
async function readLocation(): Promise<Point | LocationProblem> {
  const telegram = await telegramLocation();
  if (telegram?.isLocationAvailable) {
    const wait = telegram.isAccessGranted ? 20_000 : 90_000; // time to answer the question
    return await new Promise((resolve) => {
      const late = setTimeout(() => resolve("slow"), wait);
      telegram.getLocation((at) => {
        clearTimeout(late);
        resolve(at ? { lat: at.latitude, lng: at.longitude, age: 0 } : telegram.isAccessGranted ? "off" : "blocked");
      });
    });
  }
  if (!navigator.geolocation) return "unsupported";
  return await new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => resolve({
        lat: coords.latitude, lng: coords.longitude, age: Math.max(0, Date.now() - timestamp),
      }),
      ({ code }) => resolve(code === 1 ? "blocked" : code === 3 ? "slow" : "off"),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
  });
}

/** Opens Telegram's location settings for the bot. Only works straight from a tap. */
export async function settingsOpener(): Promise<(() => void) | null> {
  const telegram = await telegramLocation();
  return telegram ? () => telegram.openSettings() : null;
}

const http = new ConvexHttpClient(import.meta.env.VITE_CONVEX_URL as string);
/**
 * Sent on its own, not through the live connection. That would hold a point
 * while offline and deliver it later, looking newer than it is.
 */
export const sendPoint = (
  to: FunctionReference<"mutation", "public", { token: string } & Point, Result>, token: string, point: Point,
) => http.mutation(to, { token, ...point }, { skipQueue: true });

/** Sends the position every 15 seconds while `on` and the page is showing. */
export function useLocationSender(on: boolean, send: (point: Point) => Promise<Result>, onlyIfAllowed = false) {
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [problem, setProblem] = useState<LocationProblem | null>(null);
  const [stopped, setStopped] = useState(false);
  const running = useRef(0);

  useEffect(() => {
    if (!on) return;
    const run = ++running.current;
    const current = () => running.current === run;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    setProblem(null);
    setStopped(false);

    const step = async () => {
      clearTimeout(timer);
      if (busy || !current() || document.visibilityState !== "visible") return;
      busy = true;
      let again = true;
      try {
        if (!onlyIfAllowed || (await locationAllowed())) {
          const point = await readLocation();
          if (!current()) return;
          if (typeof point === "string") {
            setProblem(point);
            again = point !== "blocked" && point !== "unsupported";
          } else {
            const result = await send(point);
            if (!current()) return;
            if (result === "ok") { setSentAt(Date.now() - point.age); setProblem(null); }
            if (result === "stop") { setStopped(true); again = false; }
          }
        }
      } catch {
        if (current()) setProblem("offline");
      } finally {
        busy = false;
        if (again && current()) timer = setTimeout(step, EVERY);
      }
    };
    // Phones pause a hidden page. Catch up as soon as it's back.
    const back = () => void step();
    void step();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      running.current++;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, [on, send, onlyIfAllowed]);

  return { sentAt, problem, stopped };
}
