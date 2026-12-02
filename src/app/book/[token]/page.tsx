"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { CalendarCheck2, Car, Loader2, MapPin, Navigation } from "lucide-react";
import { cn } from "@/lib/utils";

type BookingDay = { date: string; label: string; slots: string[] };

type BookingView = {
  dealershipName: string;
  customerFirstName: string;
  repFirstName: string;
  store: { name: string; address: string; mapsUrl: string | null } | null;
  storeCode: string | null;
  stores: { code: string; name: string }[];
  vehicle: string;
  slotMinutes: number;
  expired: boolean;
  unavailable: boolean;
  canChange: boolean;
  booked: { start: string; end: string; when: string } | null;
  days: BookingDay[];
};

const STORE_TIME_ZONE = "America/Denver";

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { timeZone: STORE_TIME_ZONE, hour: "numeric", minute: "2-digit" });

function safeLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function StoreCard({ view }: { view: BookingView }) {
  if (!view.store) return null;
  const directions = safeLink(view.store.mapsUrl);
  return (
    <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{view.store.name}</p>
          {view.store.address && <p className="break-words text-muted-foreground">{view.store.address}</p>}
        </div>
      </div>
      {directions && (
        <a
          href={directions}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border bg-background px-4 text-sm font-semibold hover:bg-muted"
        >
          <Navigation className="h-4 w-4" />
          Get directions
        </a>
      )}
    </div>
  );
}

async function readView(response: Response): Promise<{ view: BookingView | null; message: string }> {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.data) {
    return { view: null, message: typeof body?.message === "string" ? body.message : "Something went wrong. Please try again." };
  }
  const data = body.data as BookingView;
  return { view: { ...data, storeCode: data.storeCode ?? null, stores: Array.isArray(data.stores) ? data.stores : [] }, message: "" };
}

export default function BookVisitPage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params?.token) ? params.token[0] : params?.token;
  const [state, setState] = React.useState<"loading" | "invalid" | "ready">("loading");
  const [view, setView] = React.useState<BookingView | null>(null);
  const [mode, setMode] = React.useState<"book" | "change">("book");
  const [dayIndex, setDayIndex] = React.useState(0);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [switchingStore, setSwitchingStore] = React.useState(false);
  const [storeError, setStoreError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [error, setError] = React.useState("");

  const base = token ? `/api/booking/${encodeURIComponent(token)}` : "";

  const load = React.useCallback(async (change = false, store?: string | null) => {
    if (!base) {
      setState("invalid");
      return null;
    }
    const query = change ? "?change=1" : store ? `?store=${encodeURIComponent(store)}` : "";
    const failed = () => {
      setState((current) => (current === "ready" ? current : "invalid"));
      setError("We couldn't load the latest times. Please check your connection and try again.");
      return null;
    };
    try {
      const { view: next } = await readView(await fetch(`${base}${query}`, { cache: "no-store" }));
      if (!next) return failed();
      setView(next);
      setState("ready");
      return next;
    } catch {
      return failed();
    }
  }, [base]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const post = async (path: string, payload: Record<string, unknown>) => {
    const response = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { status: response.status, ...(await readView(response)) };
  };

  const startChange = async () => {
    setError("");
    setNotice("");
    setPicked(null);
    setDayIndex(0);
    const next = await load(true);
    if (next?.booked) setMode("change");
  };

  const stopChange = async () => {
    setMode("book");
    setPicked(null);
    setError("");
    await load();
  };

  const pickStore = async (code: string) => {
    if (!base || !view || code === view.storeCode || switchingStore || saving) return;
    setSwitchingStore(true);
    setError("");
    setStoreError("");
    try {
      const { view: next } = await readView(await fetch(`${base}?store=${encodeURIComponent(code)}`, { cache: "no-store" }));
      if (!next) {
        setStoreError("We couldn't load that store's times. Please try again.");
        return;
      }
      setView(next);
      setPicked(null);
      setDayIndex(0);
    } catch {
      setStoreError("We couldn't load that store's times. Please check your connection and try again.");
    } finally {
      setSwitchingStore(false);
    }
  };

  const submit = async () => {
    if (!base || !picked || switchingStore) return;
    setSaving(true);
    setError("");
    setStoreError("");
    try {
      const changing = mode === "change" && Boolean(view?.booked);
      const store = changing ? null : view?.storeCode || null;
      const result = await post(changing ? "/change" : "", store ? { start: picked, store } : { start: picked });
      if (!result.view) {
        setError(result.message);
        if (result.status === 409) {
          setPicked(null);
          await load(changing, store);
        }
        return;
      }
      setView(result.view);
      setPicked(null);
      setMode("book");
      setNotice(changing ? "Your visit was moved." : "");
    } catch {
      setError("We couldn't save that. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const cancelVisit = async () => {
    if (!base) return;
    setSaving(true);
    setError("");
    try {
      const result = await post("/cancel", {});
      if (!result.view) {
        setError(result.message);
        return;
      }
      setView(result.view);
      setConfirmCancel(false);
      setNotice("Your visit was cancelled. You can pick a new time below, or reply to our text.");
    } catch {
      setError("We couldn't cancel. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const changing = mode === "change" && Boolean(view?.booked);
  const picking = Boolean(view) && (changing || (!view!.booked && !view!.expired && !view!.unavailable));
  const days = view?.days || [];
  const day = days[Math.min(dayIndex, Math.max(days.length - 1, 0))];
  const pickedDay = picked ? days.find((d) => d.slots.includes(picked)) : null;

  return (
    <div className="flex h-dvh overflow-y-auto bg-zinc-100 px-4 py-8 dark:bg-zinc-950">
      <div className="m-auto w-full max-w-md space-y-4 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        {state === "loading" && (
          <div className="flex flex-col items-center gap-3 py-10 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-6 w-6 animate-spin" />
            Loading…
          </div>
        )}

        {state === "invalid" && (
          <div className="space-y-2 py-6 text-center">
            <h1 className="text-lg font-semibold">This link isn&apos;t working</h1>
            <p className="text-sm text-muted-foreground">Please check that you opened the full link from the text we sent you, or reply to that text and we&apos;ll help.</p>
          </div>
        )}

        {view && state === "ready" && (
          <>
            <div className="space-y-1 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{view.dealershipName}</p>
              {changing && view.booked ? (
                <>
                  <h1 className="text-xl font-semibold">Pick a new time</h1>
                  <p className="text-sm text-muted-foreground">Your visit now: {view.booked.when}. Times are Utah time.</p>
                </>
              ) : view.booked ? (
                <>
                  <CalendarCheck2 className="mx-auto mt-2 h-10 w-10 text-emerald-600" />
                  <h1 className="text-xl font-semibold">You&apos;re booked{view.customerFirstName ? `, ${view.customerFirstName}` : ""}!</h1>
                  <p className="text-base font-medium" data-testid="booked-when">{view.booked.when}</p>
                  <p className="text-sm text-muted-foreground">
                    {view.repFirstName ? `${view.repFirstName} will be ready for you.` : "We'll be ready for you."} We sent the details to your phone.
                  </p>
                </>
              ) : view.expired ? (
                <>
                  <h1 className="text-lg font-semibold">This link has expired</h1>
                  <p className="text-sm text-muted-foreground">Reply to our last text and we&apos;ll send you a new one.</p>
                </>
              ) : view.unavailable ? (
                <>
                  <h1 className="text-lg font-semibold">Online booking isn&apos;t available right now</h1>
                  <p className="text-sm text-muted-foreground">Reply to our last text and we&apos;ll find a time with you.</p>
                </>
              ) : (
                <>
                  <h1 className="text-xl font-semibold">Pick a time{view.customerFirstName ? `, ${view.customerFirstName}` : ""}</h1>
                  <p className="text-sm text-muted-foreground">
                    {view.repFirstName ? `Visit ${view.repFirstName} at ${view.store?.name || "the store"}.` : `Visit us at ${view.store?.name || "the store"}.`} Times are Utah time.
                  </p>
                </>
              )}
              {view.vehicle && !view.expired && !view.unavailable && (
                <p className="inline-flex items-center gap-1.5 pt-1 text-sm text-muted-foreground">
                  <Car className="h-4 w-4" />
                  {view.vehicle}
                </p>
              )}
            </div>

            {notice && (
              <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300" data-testid="booking-notice">
                {notice}
              </p>
            )}

            {view.booked && !changing && view.canChange && (
              confirmCancel ? (
                <div className="space-y-3 rounded-xl border border-red-500/30 bg-red-500/[0.05] p-4" data-testid="cancel-confirm">
                  <p className="text-sm font-medium">Cancel your visit on {view.booked.when}?</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setConfirmCancel(false)} disabled={saving} className="h-11 rounded-lg border bg-background text-sm font-semibold hover:bg-muted">
                      Keep my visit
                    </button>
                    <button type="button" onClick={() => void cancelVisit()} disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-red-600 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60" data-testid="cancel-yes">
                      {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                      Yes, cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => void startChange()} className="h-11 rounded-lg border bg-background text-sm font-semibold hover:bg-muted" data-testid="change-time">
                    Change time
                  </button>
                  <button type="button" onClick={() => setConfirmCancel(true)} className="h-11 rounded-lg border border-red-500/30 bg-background text-sm font-semibold text-red-700 hover:bg-red-500/[0.06] dark:text-red-400" data-testid="cancel-visit">
                    Cancel visit
                  </button>
                </div>
              )
            )}

            {error && !picking && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm text-red-700 dark:text-red-400">
                {error}
              </p>
            )}

            {picking && !changing && view.stores.length > 1 && (
              <div className="space-y-2">
                <p className="text-sm font-medium" id="store-choice-label">Which store?</p>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="store-choice-label">
                  {view.stores.map((option) => (
                    <button
                      key={option.code}
                      type="button"
                      role="radio"
                      aria-checked={view.storeCode === option.code}
                      disabled={switchingStore || saving}
                      onClick={() => void pickStore(option.code)}
                      className={cn(
                        "min-h-11 rounded-lg border px-3 py-2 text-sm font-medium leading-snug transition [overflow-wrap:anywhere] disabled:opacity-60",
                        view.storeCode === option.code ? "border-emerald-600 bg-emerald-600 text-white" : "bg-background hover:bg-muted",
                      )}
                      data-testid={`store-${option.code}`}
                    >
                      {option.name}
                    </button>
                  ))}
                </div>
                {storeError && (
                  <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm text-red-700 dark:text-red-400" data-testid="store-error">
                    {storeError}
                  </p>
                )}
              </div>
            )}

            {picking && (
              days.length === 0 ? (
                <div className="space-y-3">
                  <p className="rounded-lg border bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">
                    There are no open times right now. Reply to our text and we&apos;ll find a time with you.
                  </p>
                  {error && (
                    <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm text-red-700 dark:text-red-400">
                      {error}
                    </p>
                  )}
                </div>
              ) : (
                <div className={cn("space-y-4", switchingStore && "opacity-60")} aria-busy={switchingStore}>
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Day">
                    {days.map((d, index) => (
                      <button
                        key={d.date}
                        type="button"
                        role="tab"
                        aria-selected={day?.date === d.date}
                        disabled={switchingStore}
                        onClick={() => setDayIndex(index)}
                        className={cn(
                          "min-h-11 shrink-0 rounded-lg border px-3 text-sm font-medium transition",
                          day?.date === d.date ? "border-emerald-600 bg-emerald-600 text-white" : "bg-background hover:bg-muted",
                        )}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={`Times on ${day?.label || ""}`}>
                    {(day?.slots || []).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        role="radio"
                        aria-checked={picked === slot}
                        disabled={switchingStore}
                        onClick={() => {
                          setPicked(slot);
                          setError("");
                        }}
                        className={cn(
                          "min-h-11 rounded-lg border text-sm font-medium tabular-nums transition",
                          picked === slot ? "border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-600/30 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-background hover:bg-muted",
                        )}
                      >
                        {timeLabel(slot)}
                      </button>
                    ))}
                  </div>
                  {error && (
                    <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-sm text-red-700 dark:text-red-400">
                      {error}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={!picked || saving || switchingStore}
                    onClick={() => void submit()}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    data-testid="book-button"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {picked && pickedDay ? `${changing ? "Move to" : "Book"} ${pickedDay.label} at ${timeLabel(picked)}` : "Pick a time"}
                  </button>
                </div>
              )
            )}

            {changing && (
              <button type="button" onClick={() => void stopChange()} disabled={saving} className="inline-flex min-h-10 w-full items-center justify-center text-sm font-medium text-emerald-700 hover:underline disabled:opacity-60 dark:text-emerald-400" data-testid="keep-time">
                Keep my current time
              </button>
            )}

            <StoreCard view={view} />
          </>
        )}
      </div>
    </div>
  );
}
