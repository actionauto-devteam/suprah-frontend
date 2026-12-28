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
import { AppointmentTvPipelineStrip } from "@/components/appointments/AppointmentTvPipelineStrip";
import { cn } from "@/lib/utils";
import type { TvPipelineSnapshot } from "@/lib/appointment-tv-pipeline";
import { APPOINTMENT_STATUS_CONFIG } from "@/lib/appointmentStatus";
import {
  TV_PAGE_MS,
  TV_SPOTIFY_PRESETS,
  TV_SPOTIFY_STORAGE_KEY,
  defaultTvSpotifyEmbed,
  isTvConfirmed,
  isTvNeedsFollowUp,
  tvComingColumns,
  tvComingPageSize,
  tvConfirmationLabel,
  tvCountdownLabel,
  tvDaySummary,
  tvEarlierPageSize,
  tvNowPageSize,
  tvPage,
  formatTvCustomerName,
  tvUpcomingSummary,
  tvUnconfirmedCount,
  type TvBoardBuckets,
  type TvFloorCard,
  type TvLocationChoice,
  type TvNamesMode,
} from "@/lib/appointment-tv-board";

type AppointmentTvBoardProps = {
  buckets: TvBoardBuckets;
  location: string;
  locations: TvLocationChoice[];
  clock: { time: string; date: string; zone: string };
  nowMs: number;
  lastUpdated: Date | null;
  stale: boolean;
  loading: boolean;
  demo: boolean;
  showLocation: boolean;
  musicOpen: boolean;
  namesMode: TvNamesMode;
  pipeline?: TvPipelineSnapshot | null;
  onLocationChange: (location: string) => void;
  onMusicToggle: () => void;
  onNamesToggle: () => void;
};

function statusClass(status: string): string {
  return APPOINTMENT_STATUS_CONFIG[status as keyof typeof APPOINTMENT_STATUS_CONFIG]?.pill
    ?? APPOINTMENT_STATUS_CONFIG.scheduled.pill;
}

function FloorCard({
  card,
  size,
  showLocation,
  namesMode,
  compact = false,
  tight = false,
}: {
  card: TvFloorCard;
  size: "spotlight" | "row";
  showLocation: boolean;
  namesMode: TvNamesMode;
  compact?: boolean;
  tight?: boolean;
}) {
  const spotlight = size === "spotlight";
  const meta = [card.repName, showLocation ? card.storeLabel : "", card.typeLabel].filter(Boolean).join(" · ");
  const customerName = formatTvCustomerName(card.customerName, namesMode);
  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-2xl border border-white/10 bg-white/5",
        tight ? "px-2.5 py-1" : compact ? "px-3 py-1.5" : spotlight ? "px-4 py-3 sm:px-5 sm:py-4" : "px-4 py-2.5 sm:px-5 sm:py-3",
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
        <p className={cn("shrink-0 font-semibold tabular-nums tracking-tight text-white", tight ? "text-lg" : compact ? "text-xl" : spotlight ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")}>
          {card.timeLabel}
        </p>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className={cn("min-w-0 font-semibold tracking-tight text-white [overflow-wrap:anywhere]", tight ? "text-lg" : compact ? "text-xl" : spotlight ? "text-2xl sm:text-3xl" : "text-lg sm:text-2xl")}>
              {customerName}
            </h3>
            <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider sm:text-sm", statusClass(card.status))}>
              {card.statusLabel}
            </span>
          </div>
          <p className={cn("text-white/80", tight ? "mt-0.5 text-xs" : compact ? "mt-1 text-sm" : spotlight ? "mt-1 text-base sm:text-xl" : "mt-1 text-sm sm:text-lg")}>
            {card.vehicle || card.title}
            {card.stockNumber ? <span className="whitespace-nowrap"> · Stock #{card.stockNumber}</span> : null}
          </p>
          {card.note && !compact && !tight && (
            <p className="mt-1 text-sm text-white/55 [overflow-wrap:anywhere] sm:text-base">{card.note}</p>
          )}
          {!compact && !tight && (
            <p className="mt-1.5 text-sm text-white/50">{meta}</p>
          )}
          {(compact || tight) && (
            <p className={cn("truncate text-white/50", tight ? "mt-0 text-[11px]" : "mt-0.5 text-xs")}>{meta}</p>
          )}
        </div>
      </div>
    </article>
  );
}

function UpcomingRow({
  card,
  nowMs,
  showLocation,
  namesMode,
  dense,
  tight = false,
}: {
  card: TvFloorCard;
  nowMs: number;
  showLocation: boolean;
  namesMode: TvNamesMode;
  dense: boolean;
  tight?: boolean;
}) {
  const confirmed = isTvConfirmed(card.status);
  const countdown = tvCountdownLabel(card.startMs, nowMs);
  const vehicle = [card.vehicle || card.title, card.stockNumber ? `#${card.stockNumber}` : ""]
    .filter(Boolean)
    .join(" · ");
  const meta = [card.repName, showLocation ? card.storeLabel : "", card.typeLabel].filter(Boolean).join(" · ");

  return (
    <article
      data-coming-card
      className={cn(
        "relative min-w-0 shrink-0 overflow-hidden rounded-xl border",
        tight ? "px-2 py-1" : dense ? "px-2.5 py-1.5" : "px-3 py-2 sm:px-3.5 sm:py-2.5",
        confirmed
          ? "border-white/10 bg-white/[0.04]"
          : "border-amber-400/35 bg-amber-400/[0.10]",
      )}
    >
      <div className={cn("absolute inset-y-0 left-0 w-1.5", confirmed ? "bg-emerald-400" : "bg-amber-400")} />
      <div className="flex min-w-0 items-start gap-2 sm:items-center sm:gap-3">
        <div className="w-[5.6rem] shrink-0 sm:w-[6.4rem]">
          <p className={cn("font-bold tabular-nums tracking-tight text-white", tight ? "text-base leading-none" : dense ? "text-lg leading-none" : "text-xl leading-none sm:text-2xl")}>
            {card.timeLabel}
          </p>
          {countdown ? (
            <p className={cn("mt-0.5 tabular-nums text-white/45", tight || dense ? "text-[11px]" : "text-xs sm:text-sm")}>{countdown}</p>
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h3 className={cn("min-w-0 font-semibold tracking-tight text-white sm:truncate", tight ? "text-sm" : dense ? "text-base" : "text-lg sm:text-xl")}>
              {formatTvCustomerName(card.customerName, namesMode)}
            </h3>
            <p className={cn("hidden min-w-0 truncate text-white/70 lg:block", dense ? "text-sm" : "text-sm sm:text-base")}>
              {vehicle}
            </p>
          </div>
          <p className={cn("break-words text-white/70 lg:hidden", dense ? "text-xs" : "text-sm")}>{vehicle}</p>
          <p className={cn("break-words text-white/45 sm:truncate", dense ? "text-[11px]" : "text-xs sm:text-sm")}>{meta}</p>
        </div>
        <span
          className={cn(
            "mt-0.5 shrink-0 rounded-full border px-2 py-0.5 font-bold uppercase tracking-wider sm:mt-0",
            dense ? "text-[10px] sm:text-xs" : "text-xs sm:text-sm",
            confirmed
              ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-200"
              : "border-amber-300/50 bg-amber-400/20 text-amber-100",
          )}
        >
          {tvConfirmationLabel(card.status)}
        </span>
      </div>
    </article>
  );
}

function EarlierChip({
  card,
  nowMs,
  showLocation,
  namesMode,
  dense,
  tight = false,
}: {
  card: TvFloorCard;
  nowMs: number;
  showLocation: boolean;
  namesMode: TvNamesMode;
  dense: boolean;
  tight?: boolean;
}) {
  const followUp = isTvNeedsFollowUp(card, nowMs);
  const badge = followUp ? "Follow up" : card.statusLabel;
  return (
    <span
      data-earlier-chip
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border",
        tight ? "px-1.5 py-0 text-[10px]" : dense ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-xs sm:text-sm",
        followUp
          ? "border-amber-400/40 bg-amber-400/10 text-amber-100"
          : "border-white/10 bg-white/[0.03] text-white/45",
      )}
    >
      <span className="shrink-0 tabular-nums">{card.timeLabel}</span>
      <span className="min-w-0 truncate">{formatTvCustomerName(card.customerName, namesMode)}</span>
      {showLocation && card.storeLabel ? <span className="shrink-0">{card.storeLabel}</span> : null}
      <span className={cn("shrink-0 font-semibold uppercase tracking-wider", followUp ? "text-amber-200" : "text-white/40")}>
        {badge}
      </span>
    </span>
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
  namesMode,
  compact = false,
  tight = false,
}: {
  cards: TvFloorCard[];
  size: "spotlight" | "row";
  showLocation: boolean;
  namesMode: TvNamesMode;
  compact?: boolean;
  tight?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid",
        tight ? "gap-1" : "gap-2",
        cards.length >= 3 ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" : cards.length > 1 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1",
      )}
    >
      {cards.map((card) => (
        <FloorCard key={card.id} card={card} size={size} showLocation={showLocation} namesMode={namesMode} compact={compact} tight={tight} />
      ))}
    </div>
  );
}

export function AppointmentTvBoard({
  buckets,
  location,
  locations,
  clock,
  nowMs,
  lastUpdated,
  stale,
  loading,
  demo,
  showLocation,
  musicOpen,
  namesMode,
  pipeline,
  onLocationChange,
  onMusicToggle,
  onNamesToggle,
}: AppointmentTvBoardProps) {
  const [page, setPage] = React.useState(0);
  const [nowPage, setNowPage] = React.useState(0);
  const [copied, setCopied] = React.useState(false);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [wide, setWide] = React.useState(false);
  const [shortScreen, setShortScreen] = React.useState(false);
  const [comingPageSize, setComingPageSize] = React.useState(12);
  const [earlierPage, setEarlierPage] = React.useState(0);
  const [earlierPageSize, setEarlierPageSize] = React.useState(Math.max(1, buckets.earlier.length));
  const comingBoxRef = React.useRef<HTMLElement | null>(null);
  const earlierBoxRef = React.useRef<HTMLDivElement | null>(null);
  const columns = tvComingColumns(buckets.comingUp.length, wide);
  const nowPaged = tvPage(buckets.now, nowPage, tvNowPageSize(buckets.now.length, wide));
  const paged = tvPage(buckets.comingUp, page, wide ? comingPageSize : Math.max(1, buckets.comingUp.length));
  const earlierPaged = tvPage(
    buckets.earlier,
    earlierPage,
    wide ? earlierPageSize : Math.max(1, buckets.earlier.length),
  );
  const compact = musicOpen || (wide && shortScreen);
  const tight = musicOpen && shortScreen;
  const unconfirmed = tvUnconfirmedCount(buckets.comingUp);
  const daySummary = tvDaySummary(buckets, nowMs);
  const spotifyDefault = defaultTvSpotifyEmbed(nowMs);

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
    setEarlierPage(0);
  }, [location, buckets.comingUp.length, buckets.now.length, buckets.earlier.length]);

  React.useEffect(() => {
    const box = comingBoxRef.current;
    if (!box || !wide) return;
    const measure = () => {
      const heading = box.querySelector("[data-coming-heading]");
      const sample = box.querySelector("[data-coming-card]");
      const grid = box.querySelector("[data-coming-grid]");
      const available = box.clientHeight - (heading instanceof HTMLElement ? heading.offsetHeight + 8 : 28);
      const item = sample instanceof HTMLElement
        ? Math.max(sample.getBoundingClientRect().height, sample.scrollHeight)
        : compact ? 52 : 64;
      const gap = grid instanceof HTMLElement ? Number.parseFloat(getComputedStyle(grid).rowGap || getComputedStyle(grid).gap) || 6 : 6;
      let nextSize = tvComingPageSize(available, item, columns, gap);
      if (grid instanceof HTMLElement && sample instanceof HTMLElement && grid.scrollHeight > available + 1) {
        const fittedRows = Math.max(1, Math.floor((available + gap) / (item + gap)));
        nextSize = Math.min(nextSize, fittedRows * columns);
      }
      setComingPageSize(nextSize);
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [wide, compact, musicOpen, columns, buckets.comingUp.length, paged.items.length]);

  React.useEffect(() => {
    const box = earlierBoxRef.current;
    if (!box || !wide) {
      setEarlierPageSize(Math.max(1, buckets.earlier.length));
      return;
    }
    const measure = () => {
      const chips = [...box.querySelectorAll("[data-earlier-chip]")].filter((node): node is HTMLElement => node instanceof HTMLElement);
      const sample = chips[0];
      const chipH = sample ? Math.max(sample.getBoundingClientRect().height, sample.scrollHeight) : shortScreen ? 22 : 26;
      const chipW = chips.length
        ? Math.max(96, Math.min(...chips.map((chip) => chip.getBoundingClientRect().width)))
        : 140;
      const gap = Number.parseFloat(getComputedStyle(box).rowGap || getComputedStyle(box).gap) || 6;
      const chipsPerRow = Math.max(1, Math.floor((box.clientWidth + gap) / (chipW + gap)));
      const maxHeight = chipH * 3 + gap * 2;
      if (earlierPaged.items.length === buckets.earlier.length && box.scrollHeight <= maxHeight + 2) {
        setEarlierPageSize(Math.max(1, buckets.earlier.length));
        return;
      }
      setEarlierPageSize(tvEarlierPageSize(maxHeight, chipH, chipsPerRow, gap));
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [wide, shortScreen, buckets.earlier.length, earlierPaged.items.length, showLocation]);

  React.useEffect(() => {
    if (paged.pages <= 1 && nowPaged.pages <= 1 && earlierPaged.pages <= 1) return;
    const timer = window.setInterval(() => {
      if (paged.pages > 1) setPage((current) => current + 1);
      if (nowPaged.pages > 1) setNowPage((current) => current + 1);
      if (earlierPaged.pages > 1) setEarlierPage((current) => current + 1);
    }, TV_PAGE_MS);
    return () => window.clearInterval(timer);
  }, [paged.pages, nowPaged.pages, earlierPaged.pages]);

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
      <header className={cn("sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#070b12] px-4 sm:px-7", tight ? "flex-nowrap py-1" : shortScreen ? "flex-nowrap py-1.5" : compact ? "flex-wrap py-2" : "flex-wrap py-3")}>
        <div className="min-w-0">
          <p className={cn("font-semibold uppercase tracking-[0.25em] text-emerald-400", tight ? "text-[10px]" : "text-xs sm:text-sm")}>Suprah · Appointments</p>
          <div className={cn("flex flex-wrap items-end gap-x-4 gap-y-1", tight ? "mt-0" : "mt-1")}>
            <p className={cn("font-semibold tabular-nums tracking-tight", tight ? "text-2xl" : shortScreen ? "text-3xl" : compact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl lg:text-6xl")}>{clock.time}</p>
            <p className={cn("pb-1 text-base text-white/60 sm:text-lg", shortScreen && "hidden xl:block")}>
              {clock.date} · {clock.zone}
            </p>
          </div>
        </div>
        <div className={cn("flex items-center justify-end gap-2", shortScreen ? "flex-nowrap" : "flex-wrap")}>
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
                    shortScreen && "px-2.5 py-1 text-xs sm:px-3 sm:text-sm",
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
              "inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-sm",
              shortScreen && "px-2 py-1 text-xs",
              musicOpen ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-white/10 text-white/70 hover:text-white",
            )}
          >
            <Music className="h-4 w-4" />
            Music
          </button>
          <button
            type="button"
            onClick={onNamesToggle}
            aria-pressed={namesMode === "full"}
            className={cn(
              "inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-sm",
              shortScreen && "px-2 py-1 text-xs",
              namesMode === "full" ? "border-white/20 bg-white/10 text-white" : "border-white/10 text-white/70 hover:text-white",
            )}
          >
            {namesMode === "full" ? "Names: Full" : "Names: First L."}
          </button>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={cn("inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white", shortScreen && "px-2 py-1 text-xs")}>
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
          <button type="button" onClick={() => void copyLink()} className={cn("inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white", shortScreen && "px-2 py-1 text-xs")}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy TV link"}
          </button>
          <button type="button" onClick={() => void toggleFullscreen()} className={cn("inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white", shortScreen && "px-2 py-1 text-xs")}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {fullscreen ? "Exit full screen" : "Full screen"}
          </button>
          <Link href="/crm/appointments" className={cn("inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 px-3 py-2 text-sm text-white/70 hover:text-white", shortScreen && "px-2 py-1 text-xs")}>
            <MonitorOff className="h-4 w-4" />
            Back
          </Link>
        </div>
      </header>

      {pipeline && (
        <div className={cn("shrink-0 px-4 sm:px-7", tight ? "pt-1" : "pt-1.5")}>
          <AppointmentTvPipelineStrip
            appointments={pipeline.appointments}
            stages={pipeline.stages}
            tight={tight || shortScreen}
          />
        </div>
      )}

      <div className={cn("flex shrink-0 flex-wrap items-center gap-3 px-4 text-sm text-white/45 sm:px-7", tight ? "py-0" : shortScreen ? "py-0.5" : compact ? "py-1.5" : "py-2")}>
        {demo && <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-amber-200">Sample board</span>}
        {loading && <span>Updating…</span>}
        {updatedLabel && <span>Updated {updatedLabel}</span>}
        {stale && (
          <span className="inline-flex items-center gap-1 text-amber-300">
            <WifiOff className="h-4 w-4" />
            Showing last good list
          </span>
        )}
        {buckets.phase !== "empty" && (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-white/60">
            {daySummary.label}
          </span>
        )}
        <span className={cn("ml-auto hidden items-center gap-1 lg:inline-flex", shortScreen && "lg:hidden")}>
          <Cast className="h-4 w-4" />
          Cast this tab or open the copied link on the store TV
        </span>
      </div>

      <main className={cn("flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-7 lg:overflow-hidden", tight ? "gap-1 pb-1" : shortScreen ? "gap-2 pb-2" : "gap-3")}>
        {buckets.phase === "empty" ? (
          <EmptyState title="No appointments today" body="The board will fill in as visits are booked." />
        ) : buckets.phase === "end-of-day" ? (
          <EmptyState title="That's a wrap" body="No remaining appointments today. Earlier visits are summarized below." />
        ) : (
          <>
            {buckets.now.length > 0 && (
              <section className="shrink-0">
                <div className={cn("flex items-baseline justify-between", tight ? "mb-1" : "mb-2")}>
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-emerald-400 sm:text-sm">Now</h2>
                  {nowPaged.pages > 1 && (
                    <p className="text-sm text-white/40">{nowPaged.page + 1} / {nowPaged.pages}</p>
                  )}
                </div>
                <CardGrid cards={nowPaged.items} size="spotlight" showLocation={showLocation} namesMode={namesMode} compact={compact} tight={tight} />
              </section>
            )}
            {buckets.upNext.length > 0 && (
              <section className="shrink-0">
                <div className={cn("flex items-baseline justify-between gap-3", tight ? "mb-1" : "mb-2")}>
                  <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-emerald-400 sm:text-sm">
                    {buckets.phase === "before-first" ? "First up" : "Up next"}
                  </h2>
                  {buckets.phase === "before-first" && (
                    <p className="text-sm text-white/50">The first visit of the day is coming up.</p>
                  )}
                </div>
                <CardGrid cards={buckets.upNext} size="spotlight" showLocation={showLocation} namesMode={namesMode} compact={compact} tight={tight} />
              </section>
            )}

            <section ref={comingBoxRef} className={cn("flex flex-1 flex-col overflow-hidden", tight ? "min-h-[4.5rem] lg:min-h-[5rem]" : "min-h-[5.5rem] lg:min-h-[6.5rem]")}>
              <div data-coming-heading className={cn("flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1", tight ? "mb-1" : "mb-2")}>
                <h2 className="text-xs font-bold uppercase tracking-[0.3em] text-white/50 sm:text-sm">Upcoming</h2>
                <div className="flex items-baseline gap-3">
                  {buckets.comingUp.length > 0 && (
                    <p className={cn("text-sm", unconfirmed > 0 ? "text-amber-200" : "text-white/45")}>
                      {tvUpcomingSummary(buckets.comingUp)}
                    </p>
                  )}
                  {paged.pages > 1 && (
                    <p className="text-sm text-white/40">
                      {paged.page + 1} / {paged.pages}
                    </p>
                  )}
                </div>
              </div>
              {buckets.comingUp.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-base text-white/50 sm:text-lg">
                  Nothing else on the books after this.
                </p>
              ) : (
                <div
                  data-coming-grid
                  className={cn(
                    "grid min-h-0 auto-rows-max content-start overflow-hidden",
                    tight ? "gap-1" : "gap-1.5",
                    columns === 2 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1",
                  )}
                >
                  {paged.items.map((card) => (
                    <UpcomingRow
                      key={card.id}
                      card={card}
                      nowMs={nowMs}
                      showLocation={showLocation}
                      namesMode={namesMode}
                      dense={shortScreen}
                      tight={tight}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {buckets.earlierCount > 0 && (
          <footer className={cn("shrink-0 rounded-2xl border border-white/10 bg-white/[0.03] px-4 text-white/45", tight ? "py-1" : shortScreen ? "py-1.5" : "py-2.5")}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] sm:text-sm">Earlier today · {buckets.earlierCount}</p>
              {earlierPaged.pages > 1 && (
                <p className="text-xs text-white/40 sm:text-sm">{earlierPaged.page + 1} / {earlierPaged.pages}</p>
              )}
            </div>
            <div
              ref={earlierBoxRef}
              className={cn("flex flex-wrap content-start overflow-hidden", tight ? "mt-0.5 gap-1" : shortScreen ? "mt-1 gap-1.5" : "mt-1.5 gap-1.5")}
            >
              {earlierPaged.items.map((card) => (
                <EarlierChip
                  key={card.id}
                  card={card}
                  nowMs={nowMs}
                  showLocation={showLocation}
                  namesMode={namesMode}
                  dense={shortScreen}
                  tight={tight}
                />
              ))}
            </div>
          </footer>
        )}
      </main>

      {musicOpen && (
        <aside className={cn("relative z-20 shrink-0 border-t border-white/10 bg-[#070b12] px-4 sm:px-7", tight ? "py-0.5" : shortScreen ? "py-1" : "py-2")} aria-label="Showroom music">
          <div className="mx-auto max-w-5xl">
            <SpotifyPanel
              compact
              dense={shortScreen}
              defaultEmbedUrl={spotifyDefault}
              storageKey={TV_SPOTIFY_STORAGE_KEY}
              presets={TV_SPOTIFY_PRESETS}
            />
          </div>
        </aside>
      )}
    </div>
  );
}
