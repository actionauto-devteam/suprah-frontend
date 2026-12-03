"use client";

/* ────────────────────────────────────────────────────────────────────────────
 * 🎄 ChristmasSnowmanLoader
 *
 * Holiday edition of the dashboard's "Preparing your workspace" screen:
 * a waving snowman with falling snow, a candy-cane progress bar, and a short
 * (~6s) Jingle Bells jingle (public-domain melody, 1857).
 *
 * The jingle is synthesized with the Web Audio API, so there's no audio asset
 * to ship. A few details:
 *  - It plays at most once per browser tab (sessionStorage), so a reconnect
 *    loop never replays it.
 *  - Browsers block audio until the user has interacted with the site. When
 *    that happens, the notes stay queued on a suspended AudioContext and start
 *    on the user's first tap or keypress. If the loader goes away before then,
 *    the queued jingle is thrown away, so it never starts at random later on.
 *  - Once it starts, it is allowed to finish after the loader unmounts. It's
 *    short, and cutting it off after half a second sounds broken.
 *  - The mute button is remembered in localStorage.
 *
 * Outside the holiday window (Dec 1 – Jan 6) it renders the regular loader.
 * ──────────────────────────────────────────────────────────────────────────── */

import * as React from "react";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

type LoaderVariant = "preparing" | "reconnecting";

const COPY: Record<LoaderVariant, { title: string; body: string; festiveBody: string }> = {
  preparing: {
    title: "Preparing your workspace",
    body: "Loading your account and organization access before opening the dashboard.",
    festiveBody:
      "Rolling up your account and organization access before opening the dashboard.",
  },
  reconnecting: {
    title: "Reconnecting to your workspace",
    body: "Your session is still being verified. We’ll keep trying without signing you out.",
    festiveBody:
      "Your session is still being verified. We’ll keep trying without signing you out, so stay cozy.",
  },
};

export function isHolidaySeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = Jan, 11 = Dec
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

/* ─── Sound preference + once-per-tab flag ─────────────────────────────────── */

const SOUND_PREF_KEY = "suprah:holiday-loader-sound";
const PLAYED_KEY = "suprah:holiday-jingle-played";

function readSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

function writeSoundPref(on: boolean) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, on ? "on" : "off");
  } catch {
    /* storage unavailable: preference just won't persist */
  }
}

function hasPlayedThisSession(): boolean {
  try {
    return sessionStorage.getItem(PLAYED_KEY) === "1";
  } catch {
    return false;
  }
}

function markPlayed() {
  try {
    sessionStorage.setItem(PLAYED_KEY, "1");
  } catch {
    /* ignore */
  }
}

/* ─── Jingle synth (Web Audio) ─────────────────────────────────────────────── */

const BEAT = 0.2; // seconds per quarter note (~150 bpm)

const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const F5 = 698.46;
const G5 = 783.99;

// "Jingle bells, jingle bells, jingle all the way,
//  oh what fun it is to ride in a one-horse open sleigh"
// [frequency, beats]; 32 beats total.
const MELODY: Array<[number, number]> = [
  [E5, 1], [E5, 1], [E5, 2],
  [E5, 1], [E5, 1], [E5, 2],
  [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5],
  [E5, 4],
  [F5, 1], [F5, 1], [F5, 1.5], [F5, 0.5],
  [F5, 1], [E5, 1], [E5, 1], [E5, 0.5], [E5, 0.5],
  [E5, 1], [D5, 1], [D5, 1], [E5, 1],
  [D5, 2], [G5, 2],
];
const TOTAL_BEATS = 32;

// One bass root per 4-beat bar: C C C C | F C D G
const BASS_ROOTS = [130.81, 130.81, 130.81, 130.81, 174.61, 130.81, 146.83, 196.0];

const MASTER_LEVEL = 0.16;
const JINGLE_SECONDS = TOTAL_BEATS * BEAT + 1.4;

type AudioCtor = typeof AudioContext;

function getAudioCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext ??
    null
  );
}

/** Glockenspiel-ish tone: triangle fundamental + two quick-decaying partials. */
function bell(ctx: AudioContext, out: AudioNode, freq: number, t: number, dur: number) {
  const ring = Math.max(0.35, dur * 1.6);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.5, t + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, t + ring);
  env.connect(out);

  const partials: Array<[number, OscillatorType, number]> = [
    [1, "triangle", 1],
    [2, "sine", 0.35],
    [3.01, "sine", 0.12],
  ];
  for (const [mult, type, level] of partials) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq * mult;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g).connect(env);
    osc.start(t);
    osc.stop(t + ring + 0.05);
  }
}

/** Soft plucked bass note. */
function pluck(ctx: AudioContext, out: AudioNode, freq: number, t: number, dur: number) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Sleigh-bell shake: a short burst of high-passed noise. */
function shake(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, t: number, level: number) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 6500;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(level, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  src.connect(hp).connect(env).connect(out);
  src.start(t);
  src.stop(t + 0.12);
}

/**
 * Queues the whole jingle on the context. If the context is suspended
 * (autoplay blocked), its clock is frozen, so the notes simply wait and
 * start in order once it resumes.
 */
function scheduleJingle(ctx: AudioContext) {
  const master = ctx.createGain();
  master.gain.value = MASTER_LEVEL;
  master.connect(ctx.destination);

  const t0 = ctx.currentTime + 0.08;

  let t = t0;
  for (const [freq, beats] of MELODY) {
    bell(ctx, master, freq, t, beats * BEAT);
    t += beats * BEAT;
  }

  BASS_ROOTS.forEach((root, bar) => {
    const barStart = t0 + bar * 4 * BEAT;
    pluck(ctx, master, root, barStart, 2 * BEAT);
    pluck(ctx, master, root * 1.5, barStart + 2 * BEAT, 2 * BEAT);
  });

  const len = Math.floor(ctx.sampleRate * 0.12);
  const noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  for (let i = 0; i < TOTAL_BEATS * 2; i++) {
    shake(ctx, master, noise, t0 + (i * BEAT) / 2, i % 2 === 0 ? 0.09 : 0.05);
  }

  const end = t0 + TOTAL_BEATS * BEAT;
  master.gain.setValueAtTime(MASTER_LEVEL, end);
  master.gain.linearRampToValueAtTime(0.0001, end + 1.1);
}

// Module-level so a finished-playing jingle can outlive the loader and the
// mute button can still stop it.
let currentCtx: AudioContext | null = null;

function stopJingle() {
  const ctx = currentCtx;
  currentCtx = null;
  if (ctx) void ctx.close().catch(() => undefined);
}

const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchstart"] as const;

/**
 * Starts (or queues) the jingle. Returns a cleanup that drops it if it never
 * got to start. A jingle that already started is left to finish.
 */
function startJingle(opts: { onBlocked?: () => void; onStarted?: () => void } = {}): () => void {
  const Ctor = getAudioCtor();
  if (!Ctor) return () => undefined;

  stopJingle();
  let ctx: AudioContext;
  try {
    ctx = new Ctor();
  } catch {
    return () => undefined;
  }
  currentCtx = ctx;
  scheduleJingle(ctx);

  let started = false;
  let blockedTimer: number | undefined;

  const unlock = () => {
    void ctx.resume().catch(() => undefined);
  };
  const removeUnlock = () => {
    UNLOCK_EVENTS.forEach((ev) => window.removeEventListener(ev, unlock, true));
  };

  const onStateChange = () => {
    if (started || ctx.state !== "running") return;
    started = true;
    removeUnlock();
    window.clearTimeout(blockedTimer);
    markPlayed();
    opts.onStarted?.();
    window.setTimeout(() => {
      if (currentCtx === ctx) currentCtx = null;
      void ctx.close().catch(() => undefined);
    }, JINGLE_SECONDS * 1000);
  };
  ctx.addEventListener("statechange", onStateChange);

  if (ctx.state === "running") {
    onStateChange();
  } else {
    // Works without a tap if the user already interacted with the site
    // (e.g. clicked "Sign in" moments ago); otherwise wait for one.
    unlock();
    UNLOCK_EVENTS.forEach((ev) =>
      window.addEventListener(ev, unlock, { capture: true, passive: true }),
    );
    // Only show the "tap for a jingle" hint if resume() didn't go through.
    blockedTimer = window.setTimeout(() => {
      if (!started) opts.onBlocked?.();
    }, 400);
  }

  return () => {
    removeUnlock();
    window.clearTimeout(blockedTimer);
    if (!started) {
      if (currentCtx === ctx) currentCtx = null;
      void ctx.close().catch(() => undefined);
    }
  };
}

/* ─── Visuals ──────────────────────────────────────────────────────────────── */

// Deterministic so server and client render the same markup.
const FLAKES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: (i * 0.73) % 6,
  duration: 5 + ((i * 1.3) % 4),
  size: 3 + (i % 3) * 2,
  drift: i % 2 === 0 ? 14 : -14,
}));

const CSS = `
.xsl-card {
  background:
    radial-gradient(120% 80% at 50% 0%, rgba(14,165,233,0.10), transparent 60%),
    var(--card);
}
.xsl-flake {
  position: absolute;
  top: -12px;
  border-radius: 9999px;
  background: #ffffff;
  box-shadow: 0 0 0 1px rgba(148,163,184,0.35), 0 0 6px rgba(186,230,253,0.8);
  opacity: 0.9;
  animation-name: xsl-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  pointer-events: none;
}
@keyframes xsl-fall {
  0%   { transform: translate3d(0, 0, 0); }
  50%  { transform: translate3d(var(--xsl-drift), 240px, 0); }
  100% { transform: translate3d(0, 500px, 0); }
}
.xsl-bob {
  transform-box: view-box;
  transform-origin: 100px 205px;
  animation: xsl-bob 3.2s ease-in-out infinite;
}
@keyframes xsl-bob {
  0%, 100% { transform: rotate(-2deg); }
  50%      { transform: rotate(2deg) translateY(-2px); }
}
.xsl-wave {
  transform-box: view-box;
  transform-origin: 128px 102px;
  animation: xsl-wave 0.9s ease-in-out infinite alternate;
}
@keyframes xsl-wave {
  from { transform: rotate(-14deg); }
  to   { transform: rotate(16deg); }
}
.xsl-scarf {
  transform-box: view-box;
  transform-origin: 112px 80px;
  animation: xsl-scarf 1.6s ease-in-out infinite alternate;
}
@keyframes xsl-scarf {
  from { transform: rotate(-6deg); }
  to   { transform: rotate(9deg); }
}
.xsl-eye {
  transform-box: fill-box;
  transform-origin: center;
  animation: xsl-blink 4.2s infinite;
}
@keyframes xsl-blink {
  0%, 92%, 100% { transform: scaleY(1); }
  95%           { transform: scaleY(0.1); }
}
.xsl-candy {
  background: repeating-linear-gradient(45deg, #dc2626 0 8px, #ffffff 8px 16px);
  background-size: 22.63px 22.63px;
  animation: xsl-candy 0.9s linear infinite, xsl-grow 2.6s ease-in-out infinite;
}
@keyframes xsl-candy {
  from { background-position: 0 0; }
  to   { background-position: 22.63px 0; }
}
@keyframes xsl-grow {
  0%   { width: 18%; }
  50%  { width: 82%; }
  100% { width: 18%; }
}
@media (prefers-reduced-motion: reduce) {
  .xsl-anim { animation: none !important; }
  .xsl-candy { width: 60%; }
  .xsl-flake { display: none; }
}
`;

function Snowman() {
  return (
    <svg
      viewBox="0 0 200 220"
      className="mx-auto h-44 w-40 drop-shadow-sm"
      aria-hidden="true"
      focusable="false"
    >
      {/* snow ground */}
      <ellipse cx="100" cy="206" rx="86" ry="11" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />

      <g className="xsl-bob xsl-anim">
        {/* left arm (static) */}
        <g stroke="#7c4a24" strokeWidth="3.5" strokeLinecap="round" fill="none">
          <path d="M72 102 L38 80" />
          <path d="M48 87 L40 94" />
          <path d="M46 86 L44 74" />
        </g>
        {/* right arm (waving) */}
        <g
          className="xsl-wave xsl-anim"
          stroke="#7c4a24"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M128 102 L164 78" />
          <path d="M154 85 L162 92" />
          <path d="M156 84 L156 71" />
        </g>

        {/* body */}
        <circle cx="100" cy="164" r="42" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="100" cy="106" r="30" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="100" cy="58" r="23" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />

        {/* buttons */}
        <circle cx="100" cy="96" r="3" fill="#1f2937" />
        <circle cx="100" cy="109" r="3" fill="#1f2937" />
        <circle cx="100" cy="122" r="3" fill="#1f2937" />
        <circle cx="100" cy="150" r="3.4" fill="#1f2937" />
        <circle cx="100" cy="166" r="3.4" fill="#1f2937" />

        {/* scarf */}
        <path
          d="M77 76 Q100 88 123 76 L124 84 Q100 96 76 84 Z"
          fill="#dc2626"
          stroke="#b91c1c"
          strokeWidth="1"
        />
        <g className="xsl-scarf xsl-anim">
          <rect x="106" y="80" width="11" height="30" rx="2.5" fill="#dc2626" stroke="#b91c1c" strokeWidth="1" />
          <rect x="106" y="90" width="11" height="4" fill="#16a34a" />
          <rect x="106" y="99" width="11" height="4" fill="#16a34a" />
        </g>

        {/* face */}
        <ellipse className="xsl-eye xsl-anim" cx="92" cy="53" rx="2.8" ry="3" fill="#111827" />
        <ellipse className="xsl-eye xsl-anim" cx="108" cy="53" rx="2.8" ry="3" fill="#111827" />
        <path d="M100 59 L124 63 L100 66 Z" fill="#f97316" stroke="#ea580c" strokeWidth="1" strokeLinejoin="round" />
        <g fill="#374151">
          <circle cx="90" cy="68" r="1.5" />
          <circle cx="94.5" cy="71.5" r="1.5" />
          <circle cx="100" cy="73" r="1.5" />
          <circle cx="105.5" cy="71.5" r="1.5" />
          <circle cx="110" cy="68" r="1.5" />
        </g>
        {/* rosy cheeks */}
        <circle cx="86" cy="62" r="3.5" fill="#fda4af" opacity="0.6" />
        <circle cx="114" cy="62" r="3.5" fill="#fda4af" opacity="0.6" />

        {/* top hat with holly */}
        <rect x="74" y="34" width="52" height="6" rx="2" fill="#1f2937" />
        <rect x="83" y="8" width="34" height="28" rx="3" fill="#1f2937" />
        <rect x="83" y="27" width="34" height="6" fill="#dc2626" />
        <ellipse cx="110" cy="28" rx="5" ry="2.6" fill="#16a34a" transform="rotate(-25 110 28)" />
        <ellipse cx="117" cy="27" rx="5" ry="2.6" fill="#15803d" transform="rotate(25 117 27)" />
        <circle cx="113" cy="30" r="2" fill="#ef4444" />
      </g>
    </svg>
  );
}

function SnowmanLoader({ variant }: { variant: LoaderVariant }) {
  const copy = COPY[variant];
  const [soundOn, setSoundOn] = React.useState(true);
  const [awaitingTap, setAwaitingTap] = React.useState(false);
  const cleanupRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    const on = readSoundPref();
    setSoundOn(on);
    if (on && !hasPlayedThisSession()) {
      cleanupRef.current = startJingle({
        onBlocked: () => setAwaitingTap(true),
        onStarted: () => setAwaitingTap(false),
      });
    }
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    writeSoundPref(next);
    cleanupRef.current?.();
    cleanupRef.current = null;
    setAwaitingTap(false);
    if (next) {
      // The click is a user gesture, so this plays right away.
      cleanupRef.current = startJingle({ onStarted: () => setAwaitingTap(false) });
    } else {
      stopJingle();
    }
  };

  return (
    <div
      className="min-h-screen bg-background px-4 py-8"
      role="status"
      aria-live="polite"
      aria-label={copy.title}
    >
      <style>{CSS}</style>
      <div className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center">
        <div className="xsl-card relative w-full overflow-hidden rounded-2xl border border-border/40 px-6 pb-8 pt-6 text-center shadow-sm">
          {/* falling snow */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {FLAKES.map((f, i) => (
              <span
                key={i}
                className="xsl-flake xsl-anim"
                style={
                  {
                    left: `${f.left}%`,
                    width: f.size,
                    height: f.size,
                    animationDuration: `${f.duration}s`,
                    animationDelay: `-${f.delay}s`,
                    "--xsl-drift": `${f.drift}px`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Mute holiday jingle" : "Play holiday jingle"}
            title={soundOn ? "Mute holiday jingle" : "Play holiday jingle"}
            className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/50 bg-card/80 text-muted-foreground backdrop-blur transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <div className="relative">
            <Snowman />

            <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.2em] text-red-600 dark:text-red-400">
              Happy Holidays
            </p>
            <p className="mt-1 text-sm font-black text-foreground">{copy.title}</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
              {copy.festiveBody}
            </p>

            <div
              className="mx-auto mt-6 h-2.5 w-full max-w-xs overflow-hidden rounded-full border border-border/50 bg-muted"
              aria-hidden="true"
            >
              <div className="xsl-candy xsl-anim h-full rounded-full" />
            </div>

            <p
              className={cn(
                "mt-3 text-[11px] text-muted-foreground transition-opacity",
                awaitingTap && soundOn ? "opacity-100" : "opacity-0",
              )}
              aria-hidden={!(awaitingTap && soundOn)}
            >
              🔔 Tap anywhere for a little jingle
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The original, non-holiday loader. */
function PlainWorkspaceLoader({ variant }: { variant: LoaderVariant }) {
  const copy = COPY[variant];
  return (
    <div
      className="min-h-screen bg-background px-4 py-8"
      role="status"
      aria-live="polite"
      aria-label={copy.title}
    >
      <div className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center">
        <div className="w-full rounded-2xl border border-border/40 bg-card/80 px-6 py-10 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
          </div>
          <div className="mt-5">
            <p className="text-sm font-black text-foreground">{copy.title}</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
              {copy.body}
            </p>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2" aria-hidden="true">
            <div className="h-2 animate-pulse rounded-full bg-primary/30" />
            <div className="h-2 animate-pulse rounded-full bg-muted" />
            <div className="h-2 animate-pulse rounded-full bg-muted/60" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChristmasSnowmanLoader({ variant = "preparing" }: { variant?: LoaderVariant }) {
  const [festive] = React.useState(() => isHolidaySeason());
  return festive ? <SnowmanLoader variant={variant} /> : <PlainWorkspaceLoader variant={variant} />;
}

export default ChristmasSnowmanLoader;