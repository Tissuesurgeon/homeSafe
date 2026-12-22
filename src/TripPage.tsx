import { useConvexConnectionState, useQuery } from "convex/react";
import { useEffect } from "react";
import { api } from "../convex/_generated/api";
import { formatAge, formatTime, zoneName } from "../convex/lib/time";
import { countdown, Logo, Notice, Safety, useNow, useTitle } from "./shared";

export function TripPage({ token }: { token: string }) {
  const trip = useQuery(api.tripPage.get, { token });
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const now = useNow();
  useTitle(trip ? `${trip.name}'s trip | HomeSafe` : "Trip | HomeSafe");
  useEffect(() => {
    const tag = document.createElement("meta");
    tag.name = "robots";
    tag.content = "noindex, nofollow, noarchive";
    document.head.append(tag);
    return () => tag.remove();
  }, []);

  if (trip === undefined) {
    return <Notice title="Opening the trip..."><p>This needs an internet connection.</p></Notice>;
  }
  if (trip === null) {
    return (
      <Notice title="This trip page has closed.">
        <p>Trip pages close 24 hours after the trip ends, and the details are deleted.</p>
        <p>If you're worried about someone, call them now.</p>
      </Notice>
    );
  }

  const time = (at: number) => formatTime(at, trip.timeZone);
  const { name } = trip;
  const state = {
    draft: { tone: "calm", title: "", text: "" },
    active: {
      tone: "calm", title: `${name} is on the way.`,
      text: `HomeSafe checks on them at ${time(trip.dueAt!)}.`,
    },
    checking: {
      tone: "calm", title: `Waiting for ${name} to answer.`,
      text: `If they don't, their trusted contact is alerted at ${time(trip.graceUntil!)}.`,
    },
    alerted: {
      tone: "loud",
      title: trip.alertKind === "help" ? `${name} asked for help.` : `${name} hasn't checked in.`,
      text: trip.live ? "Open the live sound from your HomeSafe chat in Telegram. A ringing phone could put them at risk."
        : trip.acknowledgedAt
        ? `The trusted contact saw the alert at ${time(trip.acknowledgedAt)}.`
        : `The alert went out at ${time(trip.alertedAt!)}. It could be a flat battery.`,
    },
    safe: { tone: "calm", title: `${name} is safe.`, text: `The trip ended at ${time(trip.endedAt ?? now)}.` },
    cancelled: { tone: "calm", title: "This trip was cancelled.", text: `It ended at ${time(trip.endedAt ?? now)}.` },
  }[trip.status];
  const target = trip.status === "active" ? trip.dueAt : trip.status === "checking" ? trip.graceUntil : undefined;
  const place = trip.lastLocation;

  return (
    <div className={`trip trip-${state.tone}`}>
      <header className="bar"><Logo /></header>
      <main className="trip-main">
        <div className="trip-state">
          <div role="status">
            <h1>{state.title}{state.tone === "loud" && <> <span>{trip.live ? "Listen before you call." : "Call them now."}</span></>}</h1>
            <p className="lede">{state.text}</p>
          </div>
          {target && (
            <p className="clock" role="timer" aria-label={`${countdown(target - now)} left`}>{countdown(target - now)}</p>
          )}
        </div>
        {hasEverConnected && !isWebSocketConnected && (
          <p className="offline" role="alert">You're offline. This page may be out of date.</p>
        )}
        {(trip.from || trip.to) && (
          <p className="board">
            {trip.from && <span><small>From</small> {trip.from}</span>}
            {trip.to && <span><small>To</small> {trip.to}</span>}
          </p>
        )}
        <dl className="facts">
          {trip.vehicle && <div><dt>Travelling in</dt><dd>{trip.vehicle}</dd></div>}
          {trip.dueAt && <div><dt>Expected home</dt><dd>{time(trip.dueAt)}</dd></div>}
          {trip.alertedAt && <div><dt>Alert sent</dt><dd>{time(trip.alertedAt)}</dd></div>}
          {trip.acknowledgedAt && <div><dt>Contact answered</dt><dd>{time(trip.acknowledgedAt)}</dd></div>}
          {!trip.endedAt && (
            <div>
              <dt>Last location</dt>
              <dd>
                {place ? (
                  <>
                    Last updated {formatAge(now - place.at)}
                    <a className="map" href={`https://maps.google.com/?q=${place.lat},${place.lng}`} target="_blank" rel="noreferrer">Open in Maps</a>
                  </>
                ) : `${name} hasn't shared a location.`}
              </dd>
            </div>
          )}
        </dl>
        <p className="trip-zone">Times are in {name}'s time zone: {zoneName(trip.timeZone)}.</p>
      </main>
      <footer className="foot"><Safety /></footer>
    </div>
  );
}
