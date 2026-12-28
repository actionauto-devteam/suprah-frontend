"use client";

import * as React from "react";
import { fetchShiftBoard, fetchTimeOffRequests } from "@/lib/api/hr-shifts";
import { todayIso } from "@/lib/hr-shifts";

export function usePendingTimeOffBadge(enabled = true, pollMs = 60_000) {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    if (!enabled) {
      setCount(0);
      return;
    }
    let alive = true;

    const load = async () => {
      const token = typeof window !== "undefined" ? localStorage.getItem("crm_token") : null;
      if (!token) {
        if (alive) setCount(0);
        return;
      }
      try {
        const list = await fetchTimeOffRequests({ scope: "team", status: "pending" }, token);
        if (!alive) return;
        if (list.canManage) {
          setCount(list.counts.pending);
          return;
        }
        setCount(0);
      } catch {
        try {
          const board = await fetchShiftBoard({ date: todayIso() }, token);
          if (alive) setCount(board.summary.pendingTimeOffRequests || 0);
        } catch {
          /* keep last known count */
        }
      }
    };

    load();
    const timer = window.setInterval(load, pollMs);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, pollMs]);

  return count;
}
