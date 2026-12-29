"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/providers/AuthProvider";
import { fetchShoppingStatus } from "@/lib/api/paymentDifferenceShopping";
import {
  REGULAR_SHOP_STORAGE_KEY,
  canBrowseDifferenceInventory,
  isWaitingForValuation,
  shouldUseRegularShop,
  type ShoppingStatus,
} from "@/lib/payment-difference-shopping";
import { LoanStep, MileageStep, TradeVehicleStep, WaitingStep } from "./ShoppingOnboarding";
import { PaymentDifferenceBrowse } from "./PaymentDifferenceBrowse";
import { Button } from "@/components/ui/button";

function readPreferRegular(): boolean {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(REGULAR_SHOP_STORAGE_KEY) === "1";
}

export function PaymentDifferenceShopGate({ regularShop }: { regularShop: React.ReactNode }) {
  const { getToken } = useAuth();
  const [token, setToken] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<ShoppingStatus | null>(null);
  const [checking, setChecking] = React.useState(true);
  const [preferRegular, setPreferRegular] = React.useState(false);
  const [browseWhileWaiting, setBrowseWhileWaiting] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);

  const loadStatus = React.useCallback(async () => {
    try {
      const nextToken = await getToken();
      if (!nextToken) {
        setStatus(null);
        return;
      }
      setToken(nextToken);
      const next = await fetchShoppingStatus(nextToken);
      setStatus(next);
    } catch {
      // Backend missing, feature unavailable, or request failed: keep today's Shop.
      setStatus(null);
    } finally {
      setChecking(false);
      setRefreshing(false);
    }
  }, [getToken]);

  React.useEffect(() => {
    setPreferRegular(readPreferRegular());
    void loadStatus();
  }, [loadStatus]);

  React.useEffect(() => {
    if (!status || !isWaitingForValuation(status.state) || preferRegular) return;
    const timer = window.setInterval(() => {
      void loadStatus();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [status, preferRegular, loadStatus]);

  const useRegular = () => {
    window.sessionStorage.setItem(REGULAR_SHOP_STORAGE_KEY, "1");
    setPreferRegular(true);
  };

  const resumeDifferenceShop = () => {
    window.sessionStorage.removeItem(REGULAR_SHOP_STORAGE_KEY);
    setPreferRegular(false);
    setBrowseWhileWaiting(false);
  };

  if (checking) {
    return (
      <div className="flex min-h-56 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (shouldUseRegularShop(status, preferRegular) || !status || !token) {
    return (
      <div className="space-y-3">
        {preferRegular && status?.featureEnabled && (
          <div className="flex flex-col gap-2 rounded-2xl border border-border/50 bg-card px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">You are browsing the regular Shop with listed prices.</p>
            <Button variant="outline" size="sm" className="rounded-xl" onClick={resumeDifferenceShop}>
              Return to payment-change Shop
            </Button>
          </div>
        )}
        {regularShop}
      </div>
    );
  }

  if (status.state === "no_trade_vehicle") {
    return <TradeVehicleStep token={token} status={status} onStatus={setStatus} onRegularShop={useRegular} />;
  }
  if (status.state === "mileage_required") {
    return <MileageStep token={token} status={status} onStatus={setStatus} onRegularShop={useRegular} />;
  }
  if (status.state === "loan_inputs_required") {
    return <LoanStep token={token} status={status} onStatus={setStatus} onRegularShop={useRegular} />;
  }
  if (isWaitingForValuation(status.state) && !browseWhileWaiting) {
    return (
      <WaitingStep
        status={status}
        onBrowse={() => setBrowseWhileWaiting(true)}
        onRegularShop={useRegular}
        onRefresh={() => {
          setRefreshing(true);
          void loadStatus();
        }}
        refreshing={refreshing}
      />
    );
  }
  if (canBrowseDifferenceInventory(status.state) || browseWhileWaiting) {
    return (
      <PaymentDifferenceBrowse
        token={token}
        status={status}
        onRegularShop={useRegular}
        onRefreshStatus={() => void loadStatus()}
      />
    );
  }

  return <>{regularShop}</>;
}
