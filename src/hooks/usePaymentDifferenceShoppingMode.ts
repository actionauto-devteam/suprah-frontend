"use client";

import * as React from "react";
import { useAuth } from "@/providers/AuthProvider";
import { fetchShoppingStatus } from "@/lib/api/paymentDifferenceShopping";
import { REGULAR_SHOP_STORAGE_KEY, shouldUseRegularShop } from "@/lib/payment-difference-shopping";

/** True when the customer is in payment-difference Shop and has not opted into regular prices. */
export function usePaymentDifferenceShoppingMode() {
  const { getToken } = useAuth();
  const [active, setActive] = React.useState(false);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (typeof window !== "undefined" && window.sessionStorage.getItem(REGULAR_SHOP_STORAGE_KEY) === "1") {
          if (!cancelled) {
            setActive(false);
            setReady(true);
          }
          return;
        }
        const token = await getToken();
        if (!token) {
          if (!cancelled) setReady(true);
          return;
        }
        const status = await fetchShoppingStatus(token);
        if (!cancelled) setActive(!shouldUseRegularShop(status, false));
      } catch {
        if (!cancelled) setActive(false);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken]);

  return { active, ready };
}
