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
  vehicle: string;
  slotMinutes: number;
  expired: boolean;
  unavailable: boolean;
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

export default function BookVisitPage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params?.token) ? params.token[0] : params?.token;
  const [state, setState] = React.useState<"loading" | "invalid" | "ready">("loading");
  const [view, setView] = React.useState<BookingView | null>(null);
  const [dayIndex, setDayIndex] = React.useState(0);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  const load = React.useCallback(async () => {
    if (!token) {
      setState("invalid");
      return;
    }
    try {
      const response = await fetch(`/api/booking/${encodeURIComponent(token)}`, { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data) {
        setState("invalid");
        return;
      }
      setView(body.data as BookingView);
      setState("ready");
    } catch {
      setState("invalid");
    }
  }, [token]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const book = async () => {
    if (!token || !picked) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/booking/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start: picked }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data) {
        setError(typeof body?.message === "string" ? body.message : "We couldn't book that time. Please try again.");
        if (response.status === 409) {
          setPicked(null);
          await load();
        }
        return;
      }
      setView(body.data as BookingView);
      setPicked(null);
    } catch {
      setError("We couldn't book that time. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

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
              {view.booked ? (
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

            {!view.booked && !view.expired && !view.unavailable && (
              days.length === 0 ? (
                <p className="rounded-lg border bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">
                  There are no open times right now. Reply to our text and we&apos;ll find a time with you.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Day">
                    {days.map((d, index) => (
                      <button
                        key={d.date}
                        type="button"
                        role="tab"
                        aria-selected={day?.date === d.date}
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
                    disabled={!picked || saving}
                    onClick={() => void book()}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    data-testid="book-button"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {picked && pickedDay ? `Book ${pickedDay.label} at ${timeLabel(picked)}` : "Pick a time"}
                  </button>
                </div>
              )
            )}

            <StoreCard view={view} />
          </>
        )}
      </div>
    </div>
  );
}
