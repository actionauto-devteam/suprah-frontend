"use client";

import * as React from "react";
import { listMyDocuments } from "@/lib/api/employee-documents";
import { pendingDocumentsCount } from "@/lib/employee-documents";

export function useMyDocumentsBadge(enabled = true, pollMs = 60_000) {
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
        const assignments = await listMyDocuments(token);
        if (alive) setCount(pendingDocumentsCount(assignments));
      } catch {
        /* keep the last known count so a blip never clears the sidebar */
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
