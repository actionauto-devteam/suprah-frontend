"use client";

import * as React from "react";
import Link from "next/link";
import {
  Cast,
  Check,
  Clock,
  Copy,
  Maximize2,
  Minimize2,
  MonitorOff,
  Music,
  WifiOff,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SpotifyPanel } from "@/components/dashboard/SpotifyPanel";
import { cn } from "@/lib/utils";
import { APPOINTMENT_STATUS_CONFIG } from "@/lib/appointmentStatus";
import {
  TV_PAGE_MS,
  groupTvCardsByTime,
  tvFitPageSize,
  tvNowPageSize,
  tvPage,
  type TvBoardBuckets,
  type TvFloorCard,
  type TvLocationChoice,
} from "@/lib/appointment-tv-board";

type AppointmentTvBoardProps = {
  buckets: TvBoardBuckets;
  location: string;
  locations: TvLocationChoice[];
  clock: { time: string; date: string; zone: string };
  lastUpdated: Date | null;
  stale: boolean;
  loading: boolean;
  demo: boolean;
  showLocation: boolean;
  musicOpen: boolean;
  onLocationChange: (location: string) => void;
  onMusicToggle: () => void;
};

function statusClass(status: string): string {
  return APPOINTMENT_STATUS_CONFIG[status as keyof typeof APPOINTMENT_STATUS_CONFIG]?.pill
    ?? APPOINTMENT_STATUS_CONFIG.scheduled.pill;
}

function FloorCard({
  card,
  size,
  showLocation,
  compact = false,
}: {
  card: TvFloorCard;
  size: "spotlight" | "row";
  showLocation: boolean;
  compact?: boolean;
}) {
  const spotlight = size === "spotlight";
  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-2xl border border-white/10 bg-white/5",
        compact ? "px-3 py-1.5" : spotlight ? "px-4 py-3 sm:px-5 sm:py-4" : "px-4 py-2.5 sm:px-5 sm:py-3",
      )}
    >
      <div
        className={cn(
          "absolute inset-y-0 left-0 w-1.5",
          APPOINTMENT_STATUS_CONFIG[card.status as keyof typeof APPOINTMENT_STATUS_CONFIG]?.bar
            ?? "bg-blue-500",
        )}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-5">
        <p className={cn("shrink-0 font-semibold tabular-nums tracking-tight text-white", compact ? "text-xl" : spotlight ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")}>
          {card.timeLabel}
        </p>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className={cn("min-w-0 font-semibold tracking-tight text-white [overflow-wrap:anywhere]", compact ? "text-xl" : spotlight ? "text-2xl sm:text-3xl" : "text-lg sm:text-2xl")}>
              {card.customerName}
            </h3>
            <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider sm:text-sm", statusClass(card.status))}>
              {card.statusLabel}
            </span>
          </div>
          <p className={cn("mt-1 text-white/80", compact ? "text-sm" : spotlight ? "text-base sm:text-xl" : "text-sm sm:text-lg")}>
            {card.vehicle || card.title}
            {card.stockNumber ? <span className="whitespace-nowrap"> · Stock #{card.stockNumber}</span> : null}
          </p>
          {card.note && !compact && (
            <p className="mt-1 text-sm text-white/55 [overflow-wrap:anywhere] sm:text-base">{card.note}</p>
          )}
          {!compact && (
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-white/50">
              {card.repName && <span>{card.repName}</span>}
              {showLocation && card.storeLabel && <span>{card.storeLabel}</span>}
              <span>{card.typeLabel}</span>
            </div>
          )}
          {compact && (
            <p className="mt-0.5 truncate text-xs text-white/50">
              {[card.repName, showLocation ? card.storeLabel : "", card.typeLabel].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-3xl border border-white/10 bg-white/5 px-8 py-12 text-center">
      <Clock className="mb-4 h-12 w-12 text-emerald-400" />
      <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">{title}</h2>
      <p className="mt-3 max-w-2xl text-xl text-white/60">{body}</p>
    </div>
  );
}

function CardGrid({
  cards,
  size,
  showLocation,
  compact = false,
}: {
  cards: TvFloorCard[];
  size: "spotlight" | "row";
  showLocation: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid gap-2",
        cards.length >= 3 ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" : cards.length > 1 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1",
      )}
    >
      {cards.map((card) => (
        <FloorCard key={card.id} card={card} size={size} showLocation={showLocation} compact={compact} />
      ))}
    </div>
  );
}

export function AppointmentTvBoard({
  buckets,
  location,
  locations,
  clock,
  lastUpdated,
  stale,
  loading,
  demo,
  showLocation,
  musicOpen,
  onLocationChange,
  onMusicToggle,
}: AppointmentTvBoardProps) {
  const [page, setPage] = React.useState(0);
  const [nowPage, setNowPage] = React.useState(0);
  const [copied, setCopied] = React.useState(false);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [wide, setWide] = React.useState(false);
  const [shortScreen, setShortScreen] = React.useState(false);
  const [comingPageSize, setComingPageSize] = React.useState(1);
  const comingBoxRef = React.useRef<HTMLElement | null>(null);
  const comingGroups = React.useMemo(() => groupTvCardsByTime(buckets.comingUp), [buckets.comingUp]);
  const nowPaged = tvPage(buckets.now, nowPage, tvNowPageSize(buckets.now.length, wide));
  const paged = tvPage(comingGroups, page, wide ? comingPageSize : Math.max(1, comingGroups.length));
  const compact = musicOpen || (wide && shortScreen);

  React.useEffect(() => {
    const syncWide = () => {
      setWide(window.innerWidth >= 1024);
      setShortScreen(window.innerHeight < 800);
    };
    syncWide();
    window.addEventListener("resize", syncWide);
    return () => window.removeEventListener("resize", syncWide);
  }, []);

  React.useEffect(() => {
    setPage(0);
    setNowPage(0);
  }, [location, buckets.comingUp.length, buckets.now.length]);

  React.useEffect(() => {
    const box = comingBoxRef.current;
    if (!box || !wide) return;
    const measure = () => {
      const heading = box.querySelector("[data-coming-heading]");
      const sample = box.querySelector("[data-coming-card]");
      const available = box.clientHeight - (heading instanceof HTMLElement ? heading.offsetHeight + 8 : 28);
      const item = sample instanceof HTMLElement ? sample.offsetHeight : compact ? 72 : 96;
      setComingPageSize(tvFitPageSize(available, item, 8));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [wide, compact, musicOpen, buckets.comingUp.length, paged.items.length]);

  React.useEffect(() => {
    if (paged.pages <= 1 && nowPaged.pages <= 1) return;
    const timer = window.setInterval(() => {
      if (paged.pages > 1) setPage((current) => current + 1);
      if (nowPaged.pages > 1) setNowPage((current) => current + 1);
    }, TV_PAGE_MS);
    return () => window.clearInterval(timer);
  }, [paged.pages, nowPaged.pages]);

  React.useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const popOutTvWindow = () => {
    window.open(window.location.href, "suprah-appointments-tv", "popup,width=1280,height=720");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Some cast browsers block fullscreen until a click; the button stays available.
    }
  };

  const updatedLabel = lastUpdated
    ? lastUpdated.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Denver" })
    : null;

  return (
    <div className="flex min-h-dvh flex-col bg-[#070b12] text-white lg:h-dvh lg:overflow-hidden">
      <header className={cn("sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#070b12] px-4 sm:px-7", compact ? "py-2" : "py-3")}>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-400 sm:text-sm">Suprah · Appointments</p>
          <div className="mt-1 flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className={cn("font-semibold tabular-nums tracking-tight", compact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl lg:text-6xl")}>{clock.time}</p>
            <p className="pb-1 text-base text-white/60 sm:text-lg">
              {clock.date} · {clock.zone}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex rounded-full border border-white/10 bg-white/5 p-1" role="tablist" aria-label="Store location">
            {locations.map((choice) => {
              const active = location === choice.id || (choice.id !== "all" && location.toLowerCase() === choice.label.toLowerCase());
              return (
                <button
                  key={choice.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onLocationChange(choice.id)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-semibold sm:px-4 sm:text-base",
                    active ? "bg-white text-black" : "text-white/70 hover:text-white",
                  )}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onMusicToggle}
            aria-pressed={musicOpen}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm",
              musicOpen ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-white/10 text-white/70 hover:text-white",
            )}
          >
            <Music className="h-4 w-4" />
            Music
          </button>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white">
                <Cast className="h-4 w-4" />
                Cast
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 border-white/10 bg-[#101722] p-4 text-white">
              <button
                type="button"
                onClick={popOutTvWindow}
                className="mb-3 w-full rounded-xl bg-white px-3 py-2 text-sm font-semibold text-black"
              >
                Pop out TV window
              </button>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">Cast while working</p>
              <p className="mt-2 text-sm text-white/75">
                Chrome / Edge: Choose Cast tab, not Cast screen, pick the TV, then switch back to your main window and keep working. Keep the TV window open and not minimized so updates and Spotify stay active.
              </p>
              <p className="mt-2 text-sm text-white/75">
                Always-on TV: Open Copy TV link in the TV&apos;s browser and sign in once.
              </p>
            </PopoverContent>
          </Popover>
          <button type="button" onClick={() => void copyLink()} className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy TV link"}
          </button>
          <button type="button" onClick={() => void toggleFullscreen()} className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white">
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {fullscreen ? "Exit full screen" : "Full screen"}
          </button>
          <Link href="/crm/appointments" className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white">
            <MonitorOff className="h-4 w-4" />
            Back
          </Link>
        </div>
      </header>

      <div className={cn("flex shrink-0 flex-wrap items-center gap-3 px-4 text-sm text-white/45 sm:px-7", compact && shortScreen ? "py-1" : "py-2")}>
        {demo && <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-amber-200">Sample board</span>}
        {loading && <span>Updating…</span>}
        {updatedLabel && <span>Updated {updatedLabel}</span>}
        {stale && (
          <span className="inline-flex items-center gap-1 text-amber-300">
            <WifiOff className="h-4 w-4" />
            Showing last good list
          </span>
        )}
        <span className="ml-auto hidden items-center gap-1 lg:inline-flex">
          <Cast className="h-4 w-4" />
          Cast this tab or open the copied link on the store TV
        </span>
      </div>

      <main className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-3 sm:px-7 lg:overflow-hidden">
        {buckets.phase === "empty" ? (
          <EmptyState title="No appointments today" body="The board will fill in as visits are booked." />
        ) : buckets.phase === "end-of-day" ? (
          <EmptyState title="That's a wrap" body="No remaining appointments today. Earlier visits are summarized below." />
        ) : (
          <>
            {buckets.now.length > 0 && (
              <section className="shrink-0">
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-emerald-400 sm:text-sm">Now</h2>
                  {nowPaged.pages > 1 && (
                    <p className="text-sm text-white/40">{nowPaged.page + 1} / {nowPaged.pages}</p>
                  )}
                </div>
                <CardGrid cards={nowPaged.items} size="spotlight" showLocation={showLocation} compact={compact} />
              </section>
            )}
            {buckets.upNext.length > 0 && (
              <section className="shrink-0">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-emerald-400 sm:text-sm">
                    {buckets.phase === "before-first" ? "First up" : "Up next"}
                  </h2>
                  {buckets.phase === "before-first" && (
                    <p className="text-sm text-white/50">The first visit of the day is coming up.</p>
                  )}
                </div>
                <CardGrid cards={buckets.upNext} size="spotlight" showLocation={showLocation} compact={compact} />
              </section>
            )}

            <section ref={comingBoxRef} className="flex min-h-[5.5rem] flex-1 flex-col overflow-hidden lg:min-h-[6.5rem]">
              <div data-coming-heading className="mb-2 flex items-baseline justify-between">
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-white/50 sm:text-sm">Coming up today</h2>
                {paged.pages > 1 && (
                  <p className="text-sm text-white/40">
                    {paged.page + 1} / {paged.pages}
                  </p>
                )}
              </div>
              {buckets.comingUp.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-base text-white/50 sm:text-lg">
                  Nothing else on the books after this.
                </p>
              ) : (
                <div className="grid min-h-0 gap-2 overflow-hidden">
                  {paged.items.map((group) => (
                    <div key={group.timeLabel} className="grid gap-2">
                      {group.cards.map((card) => (
                        <div key={card.id} data-coming-card>
                          <FloorCard card={card} size="row" showLocation={showLocation} compact={compact} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {buckets.earlierCount > 0 && (
          <footer className="shrink-0 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-white/45">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] sm:text-sm">Earlier today · {buckets.earlierCount}</p>
            <p className="mt-1 text-sm sm:truncate sm:text-base">
              {buckets.earlier
                .slice(-6)
                .map((card) => `${card.timeLabel} ${card.customerName} · ${card.statusLabel}`)
                .join("   ·   ")}
            </p>
          </footer>
        )}
      </main>

      {musicOpen && (
        <aside className={cn("relative z-20 shrink-0 border-t border-white/10 bg-[#070b12] px-4 sm:px-7", shortScreen ? "py-1" : "py-2")} aria-label="Showroom music">
          <div className="mx-auto max-w-5xl">
            <SpotifyPanel compact />
          </div>
        </aside>
      )}
    </div>
  );
}
