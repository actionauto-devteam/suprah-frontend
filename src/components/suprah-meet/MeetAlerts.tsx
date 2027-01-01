"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { meetSounds } from "@/lib/meet-sounds";
import { useOptionalCrmNotificationContext } from "@/context/CrmNotificationContext";
import { useMeetSession } from "@/components/suprah-meet/MeetSessionProvider";
import { isMeetingHere, meetingsHere } from "@/lib/meet-alerts-here";
import { openMeetRoom } from "@/lib/meet-open-room";

interface AlertMeeting { _id: string; code: string; title: string; scheduledAt: string | null; }
type AlertKind = "soon" | "live";
type OpenAlert = AlertMeeting & { kind: AlertKind };

/**
 * Polls /api/crm/meet/alerts and shows an actionable meeting card.
 * The card sits bottom-left so it never covers top-right header actions
 * such as TV Board, or the top-right toast deck.
 * Mount once in the CRM layout so alerts appear anywhere in the app.
 */
export function MeetAlerts() {
  const router = useRouter();
  const pathname = usePathname();
  const onTvBoard = pathname === "/crm/appointments/tv";
  const crmNotifications = useOptionalCrmNotificationContext();
  const crmNoticeList = crmNotifications?.notifications;
  const crmNotificationsLoading = crmNotifications?.isLoading;
  const notified = React.useRef<Set<string>>(new Set());
  const hydratedNoticeIds = React.useRef(false);
  const [alerts, setAlerts] = React.useState<OpenAlert[]>([]);
  const [index, setIndex] = React.useState(0);
  // Meetings the person is already in: the open room page, or the one they're connected to while
  // minimized. No card or sound for those, and a card already waiting goes once they're in it (2026-12-30).
  const { activeCode } = useMeetSession();
  const here = React.useRef<Set<string>>(new Set());
  React.useEffect(() => {
    const codes = meetingsHere(pathname, activeCode);
    here.current = codes;
    if (codes.size === 0) return;
    setAlerts((queue) => {
      const rest = queue.filter((alert) => !isMeetingHere(alert.code, codes));
      return rest.length === queue.length ? queue : rest;
    });
    setIndex(0);
  }, [pathname, activeCode]);

  const fire = React.useCallback((m: AlertMeeting, kind: AlertKind) => {
    if (onTvBoard) return;
    const key = `${m._id}:${kind}`;
    if (notified.current.has(key)) return;
    notified.current.add(key);
    try { sessionStorage.setItem("suprah-meet-alerted", JSON.stringify([...notified.current])); } catch {}
    if (isMeetingHere(m.code, here.current)) return;
    meetSounds.alert();
    setAlerts((current) => [...current, { ...m, kind }]);
    setIndex(0);
  }, [onTvBoard]);

  React.useEffect(() => {
    try {
      const saved = sessionStorage.getItem("suprah-meet-alerted");
      if (saved) notified.current = new Set(JSON.parse(saved));
    } catch { /* ignore */ }

    const check = async () => {
      try {
        const res = await apiClient.get("/api/crm/meet/alerts");
        const data = res.data?.data ?? {};
        (data.startingSoon ?? []).forEach((m: AlertMeeting) => fire(m, "soon"));
        (data.live ?? []).forEach((m: AlertMeeting) => fire(m, "live"));
      } catch { /* silent — never disturb the app */ }
    };

    void check();
    const t = setInterval(() => void check(), 30_000);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fire]);

  // Socket-delivered meeting reminders should be visible immediately while a
  // person is actively using Suprah. Seed existing rows first so opening the
  // app does not replay old alerts; polling still reconciles missed events.
  React.useEffect(() => {
    if (crmNotificationsLoading !== false) return;
    const notices = (crmNoticeList ?? []).filter((notice) =>
      notice.type === "suprah_meet_reminder" || notice.type === "suprah_meet_live");
    if (!hydratedNoticeIds.current) {
      notices.forEach((notice) => notified.current.add(
        `${String(notice.metadata?.meetingId ?? notice._id)}:${notice.type === "suprah_meet_live" ? "live" : "soon"}`,
      ));
      hydratedNoticeIds.current = true;
      return;
    }

    notices.forEach((notice) => {
      const code = String(notice.metadata?.meetingCode ?? "").trim();
      if (!code) return;
      fire({
        _id: String(notice.metadata?.meetingId ?? notice._id),
        code,
        title: String(notice.metadata?.meetingTitle ?? notice.title ?? "Suprah Meet"),
        scheduledAt: typeof notice.metadata?.scheduledAt === "string" ? notice.metadata.scheduledAt : null,
      }, notice.type === "suprah_meet_live" ? "live" : "soon");
    });
  }, [crmNotificationsLoading, crmNoticeList, fire]);

  React.useEffect(() => {
    if (alerts.length === 0) return;
    const timer = window.setTimeout(() => {
      setAlerts((current) => current.filter((_, i) => i !== index));
      setIndex(0);
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [alerts.length, index]);

  if (onTvBoard || alerts.length === 0) return null;

  const current = alerts[Math.min(index, alerts.length - 1)];
  const when = current.kind === "live" ? "has an open room" : `starts at ${
    current.scheduledAt ? new Date(current.scheduledAt).toLocaleTimeString("en-US", {
      timeZone: "America/Denver", hour: "numeric", minute: "2-digit", timeZoneName: "short",
    }) : "soon"}`;

  return (
    <aside
      data-meet-alert=""
      aria-live="polite"
      className="fixed left-4 right-20 z-[65] md:left-[calc(var(--sidebar-width,16rem)+1rem)] md:right-auto md:w-[356px]"
      style={{
        bottom: "calc(max(var(--mobile-bottom-nav-offset, 0px), env(safe-area-inset-bottom)) + 1rem)",
      }}
    >
      <div className="rounded-2xl border border-border/60 bg-card p-4 text-card-foreground shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Suprah Meet: {current.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">Your meeting {when} · {current.code}</p>
          </div>
          <button
            type="button"
            aria-label="Dismiss meeting alert"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted"
            onClick={() => {
              setAlerts((queue) => queue.filter((_, i) => i !== index));
              setIndex(0);
            }}
          >
            Close
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-500"
            onClick={() => openMeetRoom(current.code, (href) => router.push(href))}
          >
            {current.kind === "live" ? "Join now" : "Open"}
          </button>
          {alerts.length > 1 && (
            <>
              <button
                type="button"
                className="rounded-lg border px-3 py-1.5 text-sm"
                onClick={() => setIndex((value) => (value + 1) % alerts.length)}
              >
                {index + 1} of {alerts.length}
              </button>
              <button
                type="button"
                className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
                onClick={() => {
                  setAlerts([]);
                  setIndex(0);
                }}
              >
                Clear all
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
