"use client";

import * as React from "react";
import { CalendarClock, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/AuthProvider";

type StoreChoice = { code: string; name: string };

export function BookingLinkButton({
  leadId,
  disabled,
  onInsert,
}: {
  leadId?: string;
  disabled?: boolean;
  onInsert: (text: string) => void;
}) {
  const { getToken } = useAuth();
  const [busy, setBusy] = React.useState(false);
  const [stores, setStores] = React.useState<StoreChoice[] | null>(null);
  const insertRef = React.useRef(onInsert);
  React.useEffect(() => {
    insertRef.current = onInsert;
  });

  const request = async (storeCode?: string) => {
    if (!leadId || busy) return;
    setBusy(true);
    try {
      const token = await getToken();
      const res = await apiClient.post(
        "/api/crm/booking/links",
        { leadId, storeCode },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setStores(null);
      const message = res.data?.data?.message;
      if (message) {
        insertRef.current(message);
        toast.success("Booking link added. Check the message, then send it.");
      }
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { message?: unknown; errors?: unknown } } } | null)?.response;
      const body = response?.data;
      const issues = Array.isArray(body?.errors) ? (body.errors as { code?: string; stores?: StoreChoice[] }[]) : [];
      const pick = issues.find((item) => item?.code === "PICK_STORE");
      if (pick?.stores?.length) {
        setStores(pick.stores);
        if (response?.status !== 409 && typeof body?.message === "string") toast.info(body.message);
      } else {
        setStores(null);
        toast.error(typeof body?.message === "string" ? body.message : "Couldn't make the booking link. Try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover open={Boolean(stores)} onOpenChange={(open) => { if (!open) setStores(null); }}>
      <PopoverAnchor asChild>
        <button
          type="button"
          disabled={disabled || busy || !leadId}
          onClick={() => void request()}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-emerald-400/10 dark:hover:text-slate-300 sm:h-7 sm:w-7"
          title="Booking link"
          aria-label="Add a booking link"
          data-testid="booking-link-button"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
        </button>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="z-200 w-64 max-w-[calc(100vw-1.5rem)] gap-0 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-emerald-400/15 dark:bg-[#0f1f19]"
      >
        <p className="px-2 pb-1.5 pt-1 text-xs font-semibold text-slate-700 dark:text-slate-200">Which store is this visit for?</p>
        <div className="space-y-1" data-testid="booking-link-stores">
          {(stores || []).map((store) => (
            <button
              key={store.code}
              type="button"
              disabled={busy}
              onClick={() => void request(store.code)}
              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:text-slate-200 dark:hover:bg-emerald-400/10"
            >
              <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
              {store.name}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
