"use client";

import * as React from "react";
import { BellRing, Loader2, RefreshCw } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useCrmToken } from "@/hooks/useCrmToken";
import { Button } from "@/components/ui/button";
import {
  CRM_PUSH_ORG_HEALTH_URL,
  formatPushRequestError,
  summarizeOrgPushHealth,
  type OrgPushHealthSummary,
  type OrgPushHealthUser,
} from "@/lib/push-status";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function HealthStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold mt-0.5">{value}</p>
    </div>
  );
}

export function AdminPushHealth() {
  const crmToken = useCrmToken();
  const [role, setRole] = React.useState<string | null>(null);
  const [loadingRole, setLoadingRole] = React.useState(true);
  const [fetching, setFetching] = React.useState(false);
  const [hidden, setHidden] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [summary, setSummary] = React.useState<OrgPushHealthSummary | null>(null);
  const [unsubscribed, setUnsubscribed] = React.useState<OrgPushHealthUser[]>([]);

  React.useEffect(() => {
    const token = crmToken || (typeof window !== "undefined" ? localStorage.getItem("crm_token") : null);
    if (!token) {
      setLoadingRole(false);
      setHidden(true);
      return;
    }
    let cancelled = false;
    apiClient.get("/api/crm/me", { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => {
        if (cancelled) return;
        const data = response.data?.data || response.data;
        setRole(typeof data?.role === "string" ? data.role : null);
      })
      .catch(() => {
        if (!cancelled) setHidden(true);
      })
      .finally(() => {
        if (!cancelled) setLoadingRole(false);
      });
    return () => {
      cancelled = true;
    };
  }, [crmToken]);

  const isAdmin = role === "admin" || role === "manager";

  const fetchHealth = React.useCallback(async () => {
    const token = crmToken || (typeof window !== "undefined" ? localStorage.getItem("crm_token") : null);
    if (!token || !isAdmin) return;
    setFetching(true);
    setError(null);
    try {
      const response = await apiClient.get(CRM_PUSH_ORG_HEALTH_URL, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = response.data?.data || response.data || {};
      const next = summarizeOrgPushHealth(data, VAPID_PUBLIC_KEY);
      setSummary(next.summary);
      setUnsubscribed(next.unsubscribedStaff);
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      if (status === 403 || status === 401) {
        setHidden(true);
        return;
      }
      if (status === 404) {
        setError("Push health is not available on this server yet.");
        return;
      }
      setError(formatPushRequestError(err));
    } finally {
      setFetching(false);
    }
  }, [crmToken, isAdmin]);

  React.useEffect(() => {
    if (isAdmin) void fetchHealth();
  }, [isAdmin, fetchHealth]);

  if (hidden || loadingRole || !isAdmin) return null;

  return (
    <section className="mt-4 rounded-xl border bg-card p-4 sm:p-5 space-y-4" aria-label="Admin Push Health">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-bold">Admin Push Health</h3>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Who on the active staff roster currently has device notifications enabled.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void fetchHealth()}
          disabled={fetching}
          className="h-8 rounded-lg text-xs gap-1.5 shrink-0"
        >
          {fetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </Button>
      </div>

      {error && (
        <p className="text-xs text-rose-600">{error}</p>
      )}

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <HealthStat label="Active staff" value={summary.activeStaffTotal} />
          <HealthStat label="Subscribed" value={summary.subscribed} />
          <HealthStat label="Unsubscribed" value={summary.unsubscribed} />
          <HealthStat
            label="VAPID key"
            value={summary.vapidMatch === false ? "Mismatch" : summary.vapidMatch === true ? "Match" : "Unknown"}
          />
          <HealthStat label="SupraSpace" value={summary.supraSpace} />
          <HealthStat label="Main app" value={summary.mainApp} />
          <HealthStat label="Native" value={summary.native} />
        </div>
      )}

      {summary?.vapidMatch === false && (
        <p className="text-xs text-amber-600">
          Server VAPID fingerprint {summary.vapidPublicKeyFingerprint || "unknown"} does not match this frontend key.
        </p>
      )}

      <div>
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
          Staff with 0 push subscriptions
        </p>
        {fetching && !summary ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading roster…
          </div>
        ) : unsubscribed.length === 0 ? (
          <p className="text-xs text-muted-foreground">Every active staff member has at least one subscription.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {unsubscribed.map((user) => (
              <li key={user.userId || user.username || user.fullName} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{user.fullName || "Unknown"}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {user.username ? `@${user.username}` : "No username"}
                    {user.role ? ` · ${user.role}` : ""}
                  </p>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-orange-600 shrink-0">
                  Not enabled
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
