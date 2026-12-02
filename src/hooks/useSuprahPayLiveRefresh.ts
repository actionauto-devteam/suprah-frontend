"use client";

import * as React from "react";
import { useAuth } from "@/providers/AuthProvider";
import { initializeSocket } from "@/lib/socket.client";
import { useRefreshSuprahPay } from "@/hooks/useSuprahPay";

/** Sent by the server when a payment is paid, refunded, disputed (or decided) or cancelled. */
export const SUPRAHPAY_CHANGED = "suprahpay:changed";

/** Several changes close together (a payment and its notice, say) reload once. */
const RELOAD_AFTER_MS = 1000;

/**
 * Open SuprahPay screens refresh themselves (2026-12-02): when the server says
 * something changed, the screen reloads its own data, and every SuprahPay
 * query (settings, payouts, bills) is refreshed too. The signal carries no
 * payment details; the reload goes through the normal signed-in requests.
 */
export function useSuprahPayLiveRefresh(reload: () => void | Promise<void>): void {
  const { getToken } = useAuth();
  const refreshQueries = useRefreshSuprahPay();
  const latest = React.useRef({ reload, refreshQueries });
  React.useEffect(() => {
    latest.current = { reload, refreshQueries };
  });

  React.useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let socket: ReturnType<typeof initializeSocket> | null = null;

    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!active) return;
        void latest.current.reload();
        void latest.current.refreshQueries();
      }, RELOAD_AFTER_MS);
    };

    void (async () => {
      const token = await getToken();
      if (!token || !active) return;
      socket = initializeSocket(token);
      socket.on(SUPRAHPAY_CHANGED, onChange);
    })();

    return () => {
      active = false;
      window.clearTimeout(timer);
      socket?.off(SUPRAHPAY_CHANGED, onChange);
    };
  }, [getToken]);
}
