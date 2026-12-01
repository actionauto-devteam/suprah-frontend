"use client";

import * as React from "react";
import { resolveStopPosition, type StopPosition } from "@/lib/driver-next-stop";
import type { LoadPlace } from "@/lib/load-navigation";

export type StopToPlace = { key: string; place: LoadPlace };

/** A stop's position is checked again after this long, so a page left open stays current (2026-12-01). */
export const STOP_POSITION_REUSE_MS = 10 * 60_000;
/** A lookup the server couldn't answer is tried again after this long (2026-12-01). */
export const STOP_POSITION_RETRY_MS = 60_000;

type LookupEntry = { at: number; running: boolean; failed: boolean };

const samePosition = (a: StopPosition | null | undefined, b: StopPosition | null) =>
  a === b || (!!a && !!b && a.lat === b.lat && a.lng === b.lng);

/**
 * Map positions for load stops (the dispatcher's pin, then the server's place
 * service, Amazon Location once it's on; Mapbox only without one). A key is
 * undefined while it's being looked up and null when the stop can't be
 * placed. Put the pin or the address in the key, so an edited stop is looked
 * up again. Positions are checked again every 10 minutes; a lookup the server
 * couldn't answer shows no pin and is tried again after a minute, instead of
 * asking another map service (2026-12-01).
 */
export function useStopPositions(
  stops: StopToPlace[],
  getToken: () => Promise<string | null | undefined>,
  mapboxToken?: string | null,
): Record<string, StopPosition | null> {
  const [positions, setPositions] = React.useState<Record<string, StopPosition | null>>({});
  const lookupsRef = React.useRef(new Map<string, LookupEntry>());
  const mountedRef = React.useRef(true);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    mountedRef.current = true;
    const timer = window.setInterval(() => setTick((n) => n + 1), STOP_POSITION_RETRY_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
    };
  }, []);

  React.useEffect(() => {
    const now = Date.now();
    for (const stop of stops) {
      const entry = lookupsRef.current.get(stop.key);
      const due = !entry || (!entry.running && now - entry.at >= (entry.failed ? STOP_POSITION_RETRY_MS : STOP_POSITION_REUSE_MS));
      if (!due) continue;
      const lookup: LookupEntry = { at: now, running: true, failed: false };
      lookupsRef.current.set(stop.key, lookup);
      resolveStopPosition(stop.place, { getToken, mapboxToken })
        .then((position) => {
          lookup.running = false;
          lookup.at = Date.now();
          if (!mountedRef.current) return;
          setPositions((previous) =>
            stop.key in previous && samePosition(previous[stop.key], position) ? previous : { ...previous, [stop.key]: position },
          );
        })
        .catch(() => {
          // Couldn't be checked: keep what was shown and try again soon.
          lookup.running = false;
          lookup.failed = true;
          lookup.at = Date.now();
        });
    }
  }, [stops, getToken, mapboxToken, tick]);

  return positions;
}
