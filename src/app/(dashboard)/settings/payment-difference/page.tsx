"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Copy, KeyRound, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth, useUser } from "@/providers/AuthProvider";
import { useOrg } from "@/hooks/useOrg";
import { isStaffRole } from "@/lib/staff-only";
import {
  correctCustomerMileage,
  createShoppingKey,
  fetchHeldValuations,
  fetchShoppingAudit,
  fetchShoppingInterests,
  fetchShoppingKeys,
  fetchShoppingQueueCustomers,
  fetchShoppingSettings,
  recordStaffValuation,
  reviewHeldValuation,
  revokeShoppingKey,
  saveShoppingSettings,
  setShoppingEnabled,
  type HeldValuation,
  type ShoppingApiKey,
  type ShoppingInterestRow,
  type ShoppingQueueCustomer,
  type ShoppingSettingsView,
} from "@/lib/api/paymentDifferenceShopping";
import {
  paymentChangeHeadline,
  staffPersonLabel,
  staffQueueReasonLabel,
  staffVehicleLabel,
} from "@/lib/payment-difference-shopping";
import { userErrorMessage } from "@/lib/user-error";
import { cn } from "@/lib/utils";

const EMPTY_SETTINGS: ShoppingSettingsView = {
  enabled: false,
  readyToEnable: false,
  missingRequired: [],
  standardTermMonths: null,
  assumedAprPercent: null,
  docFee: null,
  otherFees: null,
  taxRatePercent: null,
  taxTradeCredit: null,
  valuationMaxAgeDays: null,
  mileageConfirmationMaxAgeDays: null,
  mileageToleranceMiles: null,
  maxImplausibleJumpMiles: null,
  maxSwingPercent: null,
  assistantValuationSource: null,
};

function numberOrEmpty(value: number | null | undefined) {
  return value == null ? "" : String(value);
}

export default function PaymentDifferenceSettingsPage() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const { isAdmin, isSuperAdmin, userRole } = useOrg();
  const canAdmin = Boolean(isAdmin || isSuperAdmin || userRole === "admin" || userRole === "super_admin");
  const staff = isStaffRole(user?.role) || isStaffRole(userRole);

  const [settings, setSettings] = React.useState<ShoppingSettingsView>(EMPTY_SETTINGS);
  const [draft, setDraft] = React.useState<ShoppingSettingsView>(EMPTY_SETTINGS);
  const [held, setHeld] = React.useState<HeldValuation[]>([]);
  const [interests, setInterests] = React.useState<ShoppingInterestRow[]>([]);
  const [keys, setKeys] = React.useState<ShoppingApiKey[]>([]);
  const [audit, setAudit] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [issuedKey, setIssuedKey] = React.useState<string | null>(null);
  const [keyName, setKeyName] = React.useState("Nightly valuation assistant");

  const [customerQuery, setCustomerQuery] = React.useState("");
  const [queue, setQueue] = React.useState<ShoppingQueueCustomer[]>([]);
  const [searchResults, setSearchResults] = React.useState<ShoppingQueueCustomer[]>([]);
  const [queueAvailable, setQueueAvailable] = React.useState(true);
  const [selectedCustomer, setSelectedCustomer] = React.useState<ShoppingQueueCustomer | null>(null);
  const [valuationValue, setValuationValue] = React.useState("");
  const [valuationAsOf, setValuationAsOf] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [mileageMiles, setMileageMiles] = React.useState("");

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in to continue.");
      const nextSettings = await fetchShoppingSettings(token);
      setSettings(nextSettings);
      setDraft(nextSettings);
      const [heldRows, interestRows, auditRows, queueResult] = await Promise.all([
        fetchHeldValuations(token),
        fetchShoppingInterests(token),
        fetchShoppingAudit(token),
        fetchShoppingQueueCustomers(token, { scope: "needs_valuation" }),
      ]);
      setHeld(heldRows);
      setInterests(interestRows);
      setAudit(auditRows as Array<Record<string, unknown>>);
      setQueue(queueResult.customers);
      setQueueAvailable(queueResult.available);
      if (canAdmin) {
        setKeys(await fetchShoppingKeys(token));
      }
    } catch (err) {
      setError(userErrorMessage(err, "load payment-difference shopping"));
    } finally {
      setLoading(false);
    }
  }, [getToken, canAdmin]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const token = await getToken();
          if (!token) return;
          const result = await fetchShoppingQueueCustomers(token, {
            scope: customerQuery.trim() ? "all" : "needs_valuation",
            q: customerQuery,
          });
          setQueueAvailable(result.available);
          if (customerQuery.trim()) setSearchResults(result.customers);
          else setQueue(result.customers);
        } catch {
          if (customerQuery.trim()) setSearchResults([]);
        }
      })();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [customerQuery, getToken]);

  const saveSettings = async () => {
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) return;
      const patch = {
        standardTermMonths: draft.standardTermMonths,
        assumedAprPercent: draft.assumedAprPercent,
        docFee: draft.docFee,
        otherFees: draft.otherFees,
        taxRatePercent: draft.taxRatePercent,
        taxTradeCredit: draft.taxTradeCredit,
        valuationMaxAgeDays: draft.valuationMaxAgeDays,
        mileageConfirmationMaxAgeDays: draft.mileageConfirmationMaxAgeDays,
        mileageToleranceMiles: draft.mileageToleranceMiles,
        maxImplausibleJumpMiles: draft.maxImplausibleJumpMiles,
        maxSwingPercent: draft.maxSwingPercent,
        assistantValuationSource: draft.assistantValuationSource,
      };
      const next = await saveShoppingSettings(token, patch);
      setSettings(next);
      setDraft(next);
      toast.success("Shopping settings saved");
    } catch (err) {
      toast.error(userErrorMessage(err, "save shopping settings"));
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (enabled: boolean) => {
    try {
      const token = await getToken();
      if (!token) return;
      const next = await setShoppingEnabled(token, enabled);
      setSettings(next);
      setDraft(next);
      toast.success(enabled ? "Payment-difference shopping is on" : "Payment-difference shopping is off");
    } catch (err) {
      toast.error(userErrorMessage(err, "update shopping enablement"));
    }
  };

  if (!staff) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Only dealership staff can open this screen.</div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 md:p-6">
      <div className="flex items-start gap-3">
        <Link href="/settings" className="mt-1 rounded-full p-1 hover:bg-muted" aria-label="Back to settings">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-xl font-black tracking-tight">Payment-difference shopping</h1>
          <p className="text-sm text-muted-foreground">
            Settings, trade estimates, mileage corrections, held reviews, interest, and assistant keys.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-border/50 bg-card p-4 text-sm">
          <p>{error}</p>
          <Button className="mt-3" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : (
        <Tabs defaultValue="settings">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-muted/50 p-1">
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="estimates">Estimates</TabsTrigger>
            <TabsTrigger value="held">Held ({held.length})</TabsTrigger>
            <TabsTrigger value="interest">Interest ({interests.length})</TabsTrigger>
            {canAdmin && <TabsTrigger value="keys">Keys</TabsTrigger>}
            <TabsTrigger value="audit">Audit</TabsTrigger>
          </TabsList>

          <TabsContent value="settings" className="space-y-3">
            <div className="flex items-center justify-between rounded-2xl border border-border/50 bg-card px-4 py-3">
              <div>
                <p className="text-sm font-bold">Feature {settings.enabled ? "on" : "off"}</p>
                <p className="text-xs text-muted-foreground">
                  {settings.readyToEnable ? "Required settings are saved." : `Missing: ${settings.missingRequired.join(", ") || "required settings"}`}
                </p>
              </div>
              <Switch
                checked={settings.enabled}
                disabled={!canAdmin}
                onCheckedChange={(checked) => void toggleEnabled(checked)}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border/50 bg-card p-4 sm:grid-cols-2">
              {(
                [
                  ["standardTermMonths", "Standard term (months)"],
                  ["assumedAprPercent", "Assumed APR %"],
                  ["docFee", "Doc fee"],
                  ["otherFees", "Other fees"],
                  ["taxRatePercent", "Tax rate %"],
                  ["valuationMaxAgeDays", "Valuation max age (days)"],
                  ["mileageConfirmationMaxAgeDays", "Mileage confirm max age (days)"],
                  ["mileageToleranceMiles", "Mileage tolerance (miles)"],
                  ["maxImplausibleJumpMiles", "Implausible jump (miles)"],
                  ["maxSwingPercent", "Hold swing %"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="space-y-1 text-xs font-semibold text-muted-foreground">
                  {label}
                  <Input
                    type="number"
                    disabled={!canAdmin}
                    value={numberOrEmpty(draft[key])}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        [key]: event.target.value === "" ? null : Number(event.target.value),
                      }))
                    }
                  />
                </label>
              ))}
              <label className="flex items-center justify-between gap-3 rounded-xl border border-border/50 px-3 py-2 text-sm sm:col-span-2">
                Trade-in tax credit
                <Switch
                  checked={Boolean(draft.taxTradeCredit)}
                  disabled={!canAdmin}
                  onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, taxTradeCredit: checked }))}
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-muted-foreground sm:col-span-2">
                Assistant valuation source
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  disabled={!canAdmin}
                  value={draft.assistantValuationSource ?? ""}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      assistantValuationSource: (event.target.value || null) as ShoppingSettingsView["assistantValuationSource"],
                    }))
                  }
                >
                  <option value="">Not set</option>
                  <option value="carketa">Carketa</option>
                  <option value="manheim">Manheim</option>
                </select>
              </label>
            </div>
            {canAdmin && (
              <Button className="h-10 rounded-xl" onClick={() => void saveSettings()} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save settings
              </Button>
            )}
          </TabsContent>

          <TabsContent value="estimates" className="space-y-3">
            {!queueAvailable && (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 px-4 py-3 text-sm leading-relaxed">
                The customer valuation queue is not available on this backend yet. Search will work after that endpoint is deployed.
              </div>
            )}
            <div className="rounded-2xl border border-border/50 bg-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold">Needs a valuation ({queue.length})</p>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  value={customerQuery}
                  onChange={(event) => setCustomerQuery(event.target.value)}
                  placeholder="Search name, email, or vehicle"
                />
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {(customerQuery.trim() ? searchResults : queue).length === 0 ? (
                  <p className="px-1 py-4 text-center text-xs text-muted-foreground">
                    {customerQuery.trim() ? "No matching customers." : "No customers are waiting for a valuation."}
                  </p>
                ) : (
                  (customerQuery.trim() ? searchResults : queue).map((customer) => (
                    <button
                      key={customer.userId}
                      type="button"
                      onClick={() => setSelectedCustomer(customer)}
                      className={cn(
                        "flex w-full flex-col rounded-xl border px-3 py-2 text-left text-sm",
                        selectedCustomer?.userId === customer.userId ? "border-primary bg-primary/10" : "border-border/50",
                      )}
                    >
                      <span className="font-semibold">{staffPersonLabel(customer, customer.userId)}</span>
                      <span className="text-xs text-muted-foreground">
                        {staffVehicleLabel(customer.tradeVehicle)}
                        {customer.mileage ? ` · ${customer.mileage.miles.toLocaleString()} mi` : ""}
                        {` · ${staffQueueReasonLabel(customer.reason)}`}
                      </span>
                    </button>
                  ))
                )}
              </div>
              {selectedCustomer && (
                <p className="text-xs text-muted-foreground">
                  Selected: {staffPersonLabel(selectedCustomer, selectedCustomer.userId)}
                </p>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded-2xl border border-border/50 bg-card p-4">
                <p className="text-sm font-bold">Manual trade value</p>
                <p className="text-xs text-muted-foreground">Enter the grade 4.0 trade value after the customer confirms mileage.</p>
                <Input
                  type="number"
                  placeholder="12450"
                  value={valuationValue}
                  onChange={(event) => setValuationValue(event.target.value)}
                />
                <Input type="date" value={valuationAsOf} onChange={(event) => setValuationAsOf(event.target.value)} />
                <Button
                  className="w-full rounded-xl"
                  disabled={!selectedCustomer}
                  onClick={async () => {
                    if (!selectedCustomer) return;
                    try {
                      const token = await getToken();
                      if (!token) return;
                      await recordStaffValuation(token, {
                        userId: selectedCustomer.userId,
                        value: Number(valuationValue),
                        grade: 4,
                        asOf: valuationAsOf,
                      });
                      toast.success("Trade value recorded");
                      void load();
                    } catch (err) {
                      toast.error(userErrorMessage(err, "record the trade value"));
                    }
                  }}
                >
                  Save trade value
                </Button>
              </div>
              <div className="space-y-2 rounded-2xl border border-border/50 bg-card p-4">
                <p className="text-sm font-bold">Mileage correction</p>
                <p className="text-xs text-muted-foreground">Staff may enter a reading lower than the last known value.</p>
                <Input
                  type="number"
                  placeholder="40100"
                  value={mileageMiles}
                  onChange={(event) => setMileageMiles(event.target.value)}
                />
                <Button
                  className="w-full rounded-xl"
                  variant="outline"
                  disabled={!selectedCustomer}
                  onClick={async () => {
                    if (!selectedCustomer) return;
                    try {
                      const token = await getToken();
                      if (!token) return;
                      await correctCustomerMileage(token, selectedCustomer.userId, Number(mileageMiles));
                      toast.success("Mileage corrected");
                    } catch (err) {
                      toast.error(userErrorMessage(err, "correct mileage"));
                    }
                  }}
                >
                  Save mileage
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="held" className="space-y-2">
            {held.length === 0 ? (
              <p className="rounded-2xl border border-border/50 bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                No held valuations.
              </p>
            ) : (
              held.map((row) => (
                <div key={row.id} className="rounded-2xl border border-border/50 bg-card px-4 py-3">
                  <p className="text-sm font-bold">{staffPersonLabel(row.customer, row.userId)}</p>
                  <p className="text-xs text-muted-foreground">{staffVehicleLabel(row.tradeVehicle)}</p>
                  <p className="text-sm font-bold">Held trade value ${Number(row.value).toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">
                    Mileage basis {row.mileageBasis.toLocaleString()} · as of {String(row.asOf).slice(0, 10)} · {row.holdReason || "review"}
                    {row.previousValue != null ? ` · previous $${Number(row.previousValue).toLocaleString()}` : ""}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      className="rounded-xl"
                      onClick={async () => {
                        try {
                          const token = await getToken();
                          if (!token) return;
                          await reviewHeldValuation(token, row.id, "approve");
                          toast.success("Held value approved");
                          void load();
                        } catch (err) {
                          toast.error(userErrorMessage(err, "approve the held value"));
                        }
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      onClick={async () => {
                        try {
                          const token = await getToken();
                          if (!token) return;
                          await reviewHeldValuation(token, row.id, "reject");
                          toast.success("Held value rejected");
                          void load();
                        } catch (err) {
                          toast.error(userErrorMessage(err, "reject the held value"));
                        }
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="interest" className="space-y-2">
            {interests.length === 0 ? (
              <p className="rounded-2xl border border-border/50 bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                No shopping interest yet.
              </p>
            ) : (
              interests.map((row) => (
                <div key={row.id} className="rounded-2xl border border-border/50 bg-card px-4 py-3">
                  <p className="text-sm font-bold">{staffPersonLabel(row.customer, row.userId)}</p>
                  <p className="text-xs text-muted-foreground">
                    Interested in {staffVehicleLabel(row.listing)}
                    {row.listing?.stockNumber ? ` · Stock ${row.listing.stockNumber}` : ""}
                  </p>
                  {row.tradeVehicle && (
                    <p className="text-xs text-muted-foreground">Trade: {staffVehicleLabel(row.tradeVehicle)}</p>
                  )}
                  <p className="text-sm font-bold">
                    {row.paymentDifference == null
                      ? "Estimate not ready"
                      : paymentChangeHeadline(row.paymentDifference)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.comments || "No comment"} · {row.leadSubmitted ? "Inquiry inbox received it" : "Saved on this list only"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{new Date(row.createdAt).toLocaleString()}</p>
                </div>
              ))
            )}
          </TabsContent>

          {canAdmin && (
            <TabsContent value="keys" className="space-y-3">
              <div className="rounded-2xl border border-border/50 bg-card p-4 space-y-2">
                <p className="text-sm font-bold">Issue assistant key</p>
                <p className="text-xs text-muted-foreground">The plaintext key is shown once. Store it before leaving this screen.</p>
                <Input value={keyName} onChange={(event) => setKeyName(event.target.value)} />
                <Button
                  className="rounded-xl"
                  onClick={async () => {
                    try {
                      const token = await getToken();
                      if (!token) return;
                      const created = await createShoppingKey(token, keyName);
                      setIssuedKey(created.key || null);
                      toast.success("Key created. Copy it now.");
                      void load();
                    } catch (err) {
                      toast.error(userErrorMessage(err, "create an assistant key"));
                    }
                  }}
                >
                  <KeyRound className="h-4 w-4" />
                  Create key
                </Button>
                {issuedKey && (
                  <div className="rounded-xl border border-primary/30 bg-primary/8 p-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">Copy this key now</p>
                    <p className="mt-1 break-all font-mono text-xs">{issuedKey}</p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2 rounded-xl"
                      onClick={() => {
                        void navigator.clipboard.writeText(issuedKey);
                        toast.success("Key copied");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </Button>
                  </div>
                )}
              </div>
              {keys.map((key) => (
                <div key={key.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border/50 bg-card px-4 py-3">
                  <div>
                    <p className="text-sm font-bold">{key.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {key.keyPrefix}… {key.revokedAt ? "revoked" : "active"}
                    </p>
                  </div>
                  {!key.revokedAt && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      onClick={async () => {
                        try {
                          const token = await getToken();
                          if (!token) return;
                          await revokeShoppingKey(token, key.id);
                          toast.success("Key revoked");
                          void load();
                        } catch (err) {
                          toast.error(userErrorMessage(err, "revoke the key"));
                        }
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </TabsContent>
          )}

          <TabsContent value="audit" className="space-y-2">
            {audit.length === 0 ? (
              <p className="text-sm text-muted-foreground">No audit rows yet.</p>
            ) : (
              audit.slice(0, 40).map((row, index) => (
                <div key={String(row._id ?? index)} className="rounded-xl border border-border/40 px-3 py-2 text-xs">
                  <p className="font-semibold">{String(row.action ?? "event")}</p>
                  <p className="text-muted-foreground">{String(row.createdAt ?? "")}</p>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
