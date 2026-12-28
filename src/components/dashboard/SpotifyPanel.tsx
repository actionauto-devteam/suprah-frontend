"use client";

import * as React from "react";
import { Pencil, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

function SpotifyIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.36-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.24 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.301.421-1.02.599-1.56.3z" />
    </svg>
  );
}

/**
 * Embed-based Spotify player.
 *
 * Uses Spotify's public iframe embed (open.spotify.com/embed/...), which needs
 * NO API access, NO per-user OAuth, and NO developer quota — so it works for
 * every user out of the box regardless of Spotify's Extended-Quota limits.
 *
 * Each user can paste their own playlist/album/track link; the choice is
 * remembered per browser via localStorage. A shared default is used otherwise.
 *
 * Note: logged-out visitors hear 30s previews; users logged into Spotify (free
 * or Premium) in the same browser hear full tracks. That's a Spotify embed
 * behavior, not something we control.
 */

// Default + quick presets. These are Spotify editorial playlist links; if any
// ever go stale, just replace the URL — users can always paste their own.
const DEFAULT_URL = "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"; // Today's Top Hits
const STORAGE_KEY = "suprah_spotify_embed";
const PRESETS: SpotifyPreset[] = [
  { label: "Top Hits", url: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M" },
  { label: "Lo-Fi", url: "https://open.spotify.com/playlist/0vvXsWCC9xrXsKd4FyS8kM" },
  { label: "Chill", url: "https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6" },
  { label: "Focus", url: "https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ" },
];

export type SpotifyPreset = {
  id?: string;
  label: string;
  url: string;
};

export type SpotifyPanelProps = {
  compact?: boolean;
  bare?: boolean;
  dense?: boolean;
  defaultEmbedUrl?: string;
  storageKey?: string;
  presets?: readonly SpotifyPreset[];
};

const SPOTIFY_RESOURCE_RE =
  /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(playlist|track|album|artist|show|episode)[/:]([A-Za-z0-9]+)/;

/** Convert any Spotify link/URI into its embeddable form. */
function toEmbedUrl(input: string): string | null {
  if (!input) return null;
  const m = input.match(SPOTIFY_RESOURCE_RE);
  if (!m) return null;
  const [, type, id] = m;
  return `https://open.spotify.com/embed/${type}/${id}?utm_source=suprah&theme=0`;
}

function spotifyResourceKey(input: string): string | null {
  const m = input.match(SPOTIFY_RESOURCE_RE);
  return m ? `${m[1]}:${m[2]}` : null;
}

function sameSpotifyResource(a: string, b: string): boolean {
  const left = spotifyResourceKey(a);
  const right = spotifyResourceKey(b);
  return Boolean(left && right && left === right);
}

export function SpotifyPanel({
  compact = false,
  bare = false,
  dense = false,
  defaultEmbedUrl,
  storageKey,
  presets,
}: SpotifyPanelProps) {
  const fallbackUrl = defaultEmbedUrl || DEFAULT_URL;
  const key = storageKey || STORAGE_KEY;
  const chipPresets = presets ?? PRESETS;
  const showHeaderPresets = Boolean(presets?.length);
  const [url, setUrl] = React.useState<string>(fallbackUrl);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [seasonalAuto, setSeasonalAuto] = React.useState(Boolean(defaultEmbedUrl));

  // Restore this user's saved choice (per browser).
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        setUrl(saved);
        setSeasonalAuto(false);
      } else {
        setUrl(fallbackUrl);
        setSeasonalAuto(Boolean(defaultEmbedUrl));
      }
    } catch {
      setUrl(fallbackUrl);
      setSeasonalAuto(Boolean(defaultEmbedUrl));
    }
  }, [defaultEmbedUrl, fallbackUrl, key]);

  const embedUrl = toEmbedUrl(url) || toEmbedUrl(fallbackUrl)!;
  const height = dense ? 80 : compact ? 152 : 352;
  const seasonalActive = Boolean(defaultEmbedUrl) && (seasonalAuto || sameSpotifyResource(url, defaultEmbedUrl || ""));

  const apply = (value: string) => {
    const embed = toEmbedUrl(value);
    if (!embed) {
      setError("Paste a Spotify playlist, album, or track link.");
      return;
    }
    setUrl(value);
    setSeasonalAuto(false);
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
    setError(null);
    setEditing(false);
    setDraft("");
  };

  const resetSeasonal = () => {
    setUrl(fallbackUrl);
    setSeasonalAuto(true);
    try { localStorage.removeItem(key); } catch { /* ignore */ }
    setError(null);
    setEditing(false);
    setDraft("");
  };

  const player = (
    <iframe
      key={embedUrl}
      src={embedUrl}
      title="Spotify player"
      width="100%"
      height={height}
      style={{ borderRadius: 12, border: 0, display: "block" }}
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      loading="lazy"
    />
  );

  const changeBtn = (
    <button
      onClick={() => { setDraft(""); setError(null); setEditing((v) => !v); }}
      className="flex items-center gap-1 text-xs font-medium text-muted-foreground/60 transition-colors hover:text-green-600"
    >
      <Pencil className="size-3" /> Change
    </button>
  );

  const chipClass = (active: boolean) =>
    cn(
      "rounded-full border font-semibold transition-colors",
      dense ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]",
      active
        ? "border-green-500/50 bg-green-500/15 text-green-400"
        : "border-border/40 text-muted-foreground hover:border-green-500/40 hover:text-green-600",
    );

  const headerPresets = showHeaderPresets && (
    <div className="order-3 flex w-full min-w-0 flex-wrap items-center gap-1 sm:order-none sm:w-auto sm:flex-1">
      {defaultEmbedUrl ? (
        <button type="button" onClick={resetSeasonal} className={chipClass(seasonalActive)} aria-pressed={seasonalActive}>
          Auto (Seasonal)
        </button>
      ) : null}
      {chipPresets.map((preset) => {
        const active = !seasonalAuto && sameSpotifyResource(url, preset.url);
        const isSeasonalDefault = Boolean(defaultEmbedUrl) && sameSpotifyResource(preset.url, defaultEmbedUrl || "");
        return (
          <button
            key={preset.id ?? preset.label}
            type="button"
            onClick={() => (isSeasonalDefault ? resetSeasonal() : apply(preset.url))}
            className={chipClass(active || (seasonalActive && isSeasonalDefault))}
            aria-pressed={active || (seasonalActive && isSeasonalDefault)}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );

  const editor = editing && (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") apply(draft);
            if (e.key === "Escape") { setEditing(false); setError(null); }
          }}
          placeholder="Paste a Spotify link…"
          className="min-w-0 flex-1 rounded-lg border border-border/40 bg-background/50 px-2.5 py-1.5 text-sm focus:border-green-500/40 focus:outline-none placeholder:text-muted-foreground/40"
        />
        <button onClick={() => apply(draft)} className="rounded-lg bg-green-600 p-1.5 text-white hover:bg-green-500" aria-label="Apply">
          <Check className="size-3.5" />
        </button>
        <button onClick={() => { setEditing(false); setError(null); }} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/50" aria-label="Cancel">
          <X className="size-3.5" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {chipPresets.map((p) => (
          <button
            key={p.id ?? p.label}
            onClick={() => apply(p.url)}
            className="rounded-full border border-border/40 px-2.5 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:border-green-500/40 hover:text-green-600"
          >
            {p.label}
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-rose-500">{error}</p>}
    </div>
  );

  // BARE — embedded directly inside the Welcome banner. A label + a matching
  // translucent frame around the iframe keeps Spotify's own dark embed chrome
  // from reading as an unrelated black box dropped into the glass banner.
  if (bare) {
    return (
      <div className="w-full min-w-0">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-muted-foreground/50">
            <SpotifyIcon className="size-3 text-green-500 shrink-0" /> Team Jams
          </span>
          {changeBtn}
        </div>
        <div className="overflow-hidden rounded-2xl ring-1 ring-white/10 bg-black/20 shadow-inner">
          {player}
        </div>
        {editor}
      </div>
    );
  }

  // CARD — standalone (compact or full). Dense keeps the TV player short on 720p screens.
  return (
    <section className="relative overflow-hidden rounded-3xl border border-border/40 bg-card/40 shadow-sm backdrop-blur-xl">
      <div className={cn("flex items-center justify-between gap-2 border-b border-border/20", dense ? "px-3 py-1" : "px-5 pt-4 pb-3", showHeaderPresets && "flex-wrap")}>
        <div className="flex items-center gap-2">
          <SpotifyIcon className="size-4 text-green-500 shrink-0" />
          <h2 className={cn("font-black tracking-tight", dense ? "text-sm" : "text-base")}>Spotify</h2>
        </div>
        {headerPresets}
        {changeBtn}
      </div>
      <div className={dense ? "p-1.5" : "p-4"}>
        {player}
        {editor}
      </div>
    </section>
  );
}
