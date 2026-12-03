"use client";

/* ────────────────────────────────────────────────────────────────────────────
 * 🎄 ChristmasSnowmanLoader
 *
 * Holiday edition of the dashboard's loading screen: a full-screen, text-free
 * snowy-night scene of a snowman driving a red convertible (tree in the back
 * seat) past scrolling hills and pines, under a moon, twinkling stars and a
 * shooting star, with snow falling across the whole screen, plus a short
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
 *  - No visible text: the loading message is only exposed to screen readers
 *    (aria-label), so assistive tech still announces what's happening.
 *  - Once it starts, it is allowed to finish after the loader unmounts. It's
 *    short, and cutting it off after half a second sounds broken.
 *  - The mute button is remembered in localStorage.
 *
 * Outside the holiday window (Dec 1 – Jan 6) it renders the regular loader.
 * ──────────────────────────────────────────────────────────────────────────── */

import * as React from "react";
import { Volume2, VolumeX } from "lucide-react";

type LoaderVariant = "preparing" | "reconnecting";

const COPY: Record<LoaderVariant, { title: string; body: string }> = {
  preparing: {
    title: "Preparing your workspace",
    body: "Loading your account and organization access before opening the dashboard.",
  },
  reconnecting: {
    title: "Reconnecting to your workspace",
    body: "Your session is still being verified. We’ll keep trying without signing you out.",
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
const FLAKES = Array.from({ length: 44 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: (i * 0.71) % 9,
  duration: 7 + ((i * 1.3) % 6),
  size: 3 + (i % 4) * 1.5,
  drift: i % 2 === 0 ? 26 : -26,
}));

const STARS: Array<[number, number, number]> = [
  [36, 30, 0], [88, 16, 0.6], [146, 42, 1.2], [212, 14, 0.3], [262, 36, 1.6],
  [372, 22, 0.9], [120, 74, 1.9], [24, 88, 1.1], [304, 84, 0.4], [184, 62, 2.2],
];

const CSS = `
.xsl-flake {
  position: absolute;
  top: -14px;
  border-radius: 9999px;
  background: #bfdbfe;
  box-shadow: 0 0 6px rgba(147,197,253,0.9);
  opacity: 0.95;
  animation-name: xsl-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  pointer-events: none;
}
.dark .xsl-flake {
  background: #ffffff;
  box-shadow: 0 0 6px rgba(186,230,253,0.8);
}
@keyframes xsl-fall {
  0%   { transform: translate3d(0, 0, 0); }
  50%  { transform: translate3d(var(--xsl-drift), 55vh, 0); }
  100% { transform: translate3d(0, 112vh, 0); }
}

/* sky */
.xsl-hill-back { fill: #dbeafe; }
.dark .xsl-hill-back { fill: #1e3a5f; }
.xsl-twinkle {
  transform-box: fill-box;
  transform-origin: center;
  animation: xsl-twinkle 2.4s ease-in-out infinite;
}
@keyframes xsl-twinkle {
  0%, 100% { transform: scale(0.5); opacity: 0.35; }
  50%      { transform: scale(1.15); opacity: 1; }
}
.xsl-moonglow {
  transform-box: fill-box;
  transform-origin: center;
  animation: xsl-glow 3.5s ease-in-out infinite alternate;
}
@keyframes xsl-glow {
  from { transform: scale(0.92); opacity: 0.55; }
  to   { transform: scale(1.08); opacity: 0.9; }
}
.xsl-shoot {
  animation: xsl-shoot 7s ease-in infinite;
  animation-delay: 1.5s;
  opacity: 0;
}
@keyframes xsl-shoot {
  0%, 82% { transform: translate(0, 0); opacity: 0; }
  84%     { opacity: 1; }
  96%     { transform: translate(-170px, 70px); opacity: 0; }
  100%    { transform: translate(-170px, 70px); opacity: 0; }
}

/* parallax scrolling (each layer's art repeats every 400 units) */
.xsl-scroll-slow { animation: xsl-scroll 16s linear infinite; }
.xsl-scroll-mid  { animation: xsl-scroll 9s linear infinite; }
.xsl-scroll-fast { animation: xsl-scroll 4.5s linear infinite; }
@keyframes xsl-scroll {
  from { transform: translateX(0); }
  to   { transform: translateX(-400px); }
}
.xsl-road { animation: xsl-road 0.5s linear infinite; }
@keyframes xsl-road {
  to { stroke-dashoffset: 38; }
}

/* car */
.xsl-drive {
  animation: xsl-drive 5s ease-in-out infinite;
}
@keyframes xsl-drive {
  0%, 100% { transform: translateX(-6px); }
  50%      { transform: translateX(8px); }
}
.xsl-bounce {
  animation: xsl-bounce 0.42s ease-in-out infinite alternate;
}
@keyframes xsl-bounce {
  from { transform: translateY(0) rotate(0deg); }
  to   { transform: translateY(-2.5px) rotate(-0.6deg); }
}
.xsl-spin {
  transform-box: fill-box;
  transform-origin: center;
  animation: xsl-spin 0.45s linear infinite;
}
@keyframes xsl-spin {
  to { transform: rotate(360deg); }
}
.xsl-speed {
  animation: xsl-speed 0.6s linear infinite;
}
@keyframes xsl-speed {
  0%   { transform: translateX(14px); opacity: 0; }
  30%  { opacity: 1; }
  100% { transform: translateX(-12px); opacity: 0; }
}
.xsl-puff {
  transform-box: fill-box;
  transform-origin: center;
  animation: xsl-puff 1.8s ease-out infinite;
}
@keyframes xsl-puff {
  0%   { transform: translate(0, 0) scale(0.6); opacity: 0.85; }
  100% { transform: translate(-26px, -12px) scale(1.9); opacity: 0; }
}
.xsl-spray {
  transform-box: fill-box;
  transform-origin: center;
  animation: xsl-spray 0.9s ease-out infinite;
}
@keyframes xsl-spray {
  0%   { transform: translate(0, 0) scale(1); opacity: 0.9; }
  100% { transform: translate(-22px, -14px) scale(0.4); opacity: 0; }
}
.xsl-beam {
  animation: xsl-beam 1.4s ease-in-out infinite alternate;
}
@keyframes xsl-beam {
  from { opacity: 0.22; }
  to   { opacity: 0.48; }
}
.xsl-nose {
  transform-box: fill-box;
  transform-origin: center;
  animation: xsl-nose 1s ease-in-out infinite alternate;
}
@keyframes xsl-nose {
  from { opacity: 0.35; transform: scale(0.8); }
  to   { opacity: 0.9; transform: scale(1.25); }
}
.xsl-tree-sway {
  transform-box: view-box;
  transform-origin: 56px 120px;
  animation: xsl-tree-sway 0.8s ease-in-out infinite alternate;
}
@keyframes xsl-tree-sway {
  from { transform: rotate(-3deg); }
  to   { transform: rotate(2deg); }
}

/* snowman */
.xsl-wave {
  transform-box: view-box;
  transform-origin: 100px 98px;
  animation: xsl-wave 0.8s ease-in-out infinite alternate;
}
@keyframes xsl-wave {
  from { transform: rotate(-16deg); }
  to   { transform: rotate(14deg); }
}
.xsl-scarf {
  transform-box: view-box;
  transform-origin: 104px 88px;
  animation: xsl-scarf 0.3s ease-in-out infinite alternate;
}
@keyframes xsl-scarf {
  from { transform: rotate(-6deg); }
  to   { transform: rotate(6deg); }
}
.xsl-hat {
  transform-box: view-box;
  transform-origin: 116px 48px;
  animation: xsl-hat 1.6s ease-in-out infinite;
}
@keyframes xsl-hat {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  40%      { transform: rotate(-8deg) translateY(-3px); }
  60%      { transform: rotate(-5deg) translateY(-2px); }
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

@media (prefers-reduced-motion: reduce) {
  .xsl-anim { animation: none !important; }
  .xsl-shoot { display: none; }
  .xsl-flake { display: none; }
}
`;

function Star({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <polygon
      className="xsl-twinkle xsl-anim"
      style={{ animationDelay: `-${delay}s` }}
      points={`${x},${y - 4} ${x + 1.2},${y - 1.2} ${x + 4},${y} ${x + 1.2},${y + 1.2} ${x},${y + 4} ${x - 1.2},${y + 1.2} ${x - 4},${y} ${x - 1.2},${y - 1.2}`}
      fill="#facc15"
    />
  );
}

function PineTree({ x, scale = 1 }: { x: number; scale?: number }) {
  const s = scale;
  const base = 214;
  return (
    <g>
      <rect x={x - 2 * s} y={base - 8 * s} width={4 * s} height={8 * s} fill="#78350f" />
      <polygon points={`${x},${base - 46 * s} ${x - 12 * s},${base - 26 * s} ${x + 12 * s},${base - 26 * s}`} fill="#166534" />
      <polygon points={`${x},${base - 36 * s} ${x - 16 * s},${base - 8 * s} ${x + 16 * s},${base - 8 * s}`} fill="#14532d" />
      <path
        d={`M${x - 7 * s} ${base - 34 * s} L${x} ${base - 46 * s} L${x + 7 * s} ${base - 34 * s} M${x - 10 * s} ${base - 16 * s} L${x - 4 * s} ${base - 24 * s} M${x + 10 * s} ${base - 16 * s} L${x + 4 * s} ${base - 24 * s}`}
        stroke="#f8fafc"
        strokeWidth={2.2 * s}
        strokeLinecap="round"
        fill="none"
      />
    </g>
  );
}

/** The car + snowman, drawn in a 270×200 box (road contact at y≈175). */
function SnowmanCar() {
  return (
    <g>
      {/* speed lines */}
      <g stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" className="xsl-speed xsl-anim">
        <path d="M2 112 H22" />
        <path d="M8 128 H26" />
        <path d="M0 140 H14" />
      </g>

      {/* exhaust puffs */}
      <g fill="#cbd5e1">
        <circle className="xsl-puff xsl-anim" cx="24" cy="152" r="5" />
        <circle className="xsl-puff xsl-anim" cx="24" cy="152" r="5" style={{ animationDelay: "-0.6s" }} />
        <circle className="xsl-puff xsl-anim" cx="24" cy="152" r="5" style={{ animationDelay: "-1.2s" }} />
      </g>

      {/* snow kicked up by the back wheel */}
      <g fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.6">
        {[0, 0.22, 0.45, 0.67].map((d, i) => (
          <circle
            key={i}
            className="xsl-spray xsl-anim"
            cx={58 - i * 2}
            cy={170 - (i % 2) * 3}
            r={2.2 - (i % 2) * 0.6}
            style={{ animationDelay: `-${d}s` }}
          />
        ))}
      </g>

      {/* everything that bounces on the suspension */}
      <g className="xsl-bounce xsl-anim">
        {/* Christmas tree in the back seat */}
        <g className="xsl-tree-sway xsl-anim">
          <polygon points="56,66 44,88 68,88" fill="#16a34a" />
          <polygon points="56,78 40,102 72,102" fill="#15803d" />
          <polygon points="56,92 36,120 76,120" fill="#166534" />
          <polygon points="56,57 58,62 63,62 59,65 61,70 56,67 51,70 53,65 49,62 54,62" fill="#facc15" />
          <circle className="xsl-twinkle xsl-anim" cx="52" cy="84" r="2" fill="#ef4444" />
          <circle className="xsl-twinkle xsl-anim" style={{ animationDelay: "-0.8s" }} cx="61" cy="96" r="2" fill="#facc15" />
          <circle className="xsl-twinkle xsl-anim" style={{ animationDelay: "-1.6s" }} cx="48" cy="108" r="2" fill="#60a5fa" />
          <circle className="xsl-twinkle xsl-anim" style={{ animationDelay: "-0.4s" }} cx="64" cy="112" r="2" fill="#ef4444" />
        </g>

        {/* waving arm (behind the body) */}
        <g className="xsl-wave xsl-anim" stroke="#7c4a24" strokeWidth="3.5" strokeLinecap="round" fill="none">
          <path d="M100 98 L84 70" />
          <path d="M88 77 L80 78" />
          <path d="M87 75 L88 66" />
        </g>

        {/* snowman */}
        <circle cx="116" cy="106" r="22" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
        <circle cx="116" cy="98" r="2.6" fill="#1f2937" />
        <circle cx="116" cy="109" r="2.6" fill="#1f2937" />
        <circle cx="116" cy="64" r="17" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />

        {/* scarf, tail streaming back in the wind */}
        <g className="xsl-scarf xsl-anim">
          <path d="M103 84 Q88 79 70 86 L72 94 Q88 88 104 92 Z" fill="#dc2626" stroke="#b91c1c" strokeWidth="1" />
          <path d="M84 83 L86 91" stroke="#16a34a" strokeWidth="3" />
          <path d="M77 85 L79 92" stroke="#16a34a" strokeWidth="3" />
        </g>
        <path d="M100 78 Q116 88 132 78 L133 85 Q116 95 99 85 Z" fill="#dc2626" stroke="#b91c1c" strokeWidth="1" />

        {/* face (looking at the road ahead) */}
        <ellipse className="xsl-eye xsl-anim" cx="112" cy="60" rx="2.4" ry="2.6" fill="#111827" />
        <ellipse className="xsl-eye xsl-anim" cx="124" cy="60" rx="2.4" ry="2.6" fill="#111827" />
        <path d="M120 65 L140 68 L120 71 Z" fill="#f97316" stroke="#ea580c" strokeWidth="1" strokeLinejoin="round" />
        <g fill="#374151">
          <circle cx="109" cy="71" r="1.3" />
          <circle cx="113" cy="74" r="1.3" />
          <circle cx="118" cy="75" r="1.3" />
          <circle cx="123" cy="73.5" r="1.3" />
        </g>
        <circle cx="106" cy="66" r="3" fill="#fda4af" opacity="0.6" />

        {/* top hat, lifting in the wind */}
        <g className="xsl-hat xsl-anim">
          <g stroke="#64748b" strokeWidth="1.5">
            <rect x="103" y="24" width="26" height="23" rx="3" fill="#1f2937" />
            <rect x="96" y="45" width="40" height="5" rx="2" fill="#1f2937" />
          </g>
          <rect x="103" y="39" width="26" height="5" fill="#dc2626" />
          <circle cx="124" cy="41" r="1.8" fill="#ef4444" />
          <ellipse cx="120" cy="40" rx="4" ry="2" fill="#16a34a" transform="rotate(-25 120 40)" />
        </g>

        {/* steering wheel + driving arm */}
        <path d="M150 118 L146 108" stroke="#1f2937" strokeWidth="3" strokeLinecap="round" />
        <path d="M134 100 L146 104" stroke="#7c4a24" strokeWidth="3.5" strokeLinecap="round" />
        <ellipse cx="146" cy="104" rx="4" ry="10" fill="none" stroke="#1f2937" strokeWidth="3" />

        {/* car body */}
        <path
          d="M30 148 C30 130 38 120 56 119 L150 118 C176 116 204 118 220 124 C230 128 234 136 234 146 L234 150 C234 155 230 158 225 158 L38 158 C33 158 30 154 30 148 Z"
          fill="#dc2626"
          stroke="#991b1b"
          strokeWidth="1.5"
        />
        <path d="M40 128 H226" stroke="#fecaca" strokeWidth="2" opacity="0.7" />
        <path d="M108 122 V152" stroke="#991b1b" strokeWidth="1.5" />
        <rect x="114" y="132" width="10" height="3" rx="1.5" fill="#fecaca" />
        {/* holly on the hood */}
        <ellipse cx="196" cy="124" rx="5" ry="2.4" fill="#16a34a" transform="rotate(-20 196 124)" />
        <ellipse cx="204" cy="124" rx="5" ry="2.4" fill="#15803d" transform="rotate(20 204 124)" />
        <circle cx="200" cy="126" r="2" fill="#fef08a" />

        {/* windshield */}
        <polygon points="150,118 160,92 165,92 157,118" fill="#bae6fd" opacity="0.7" stroke="#94a3b8" strokeWidth="1" />

        {/* lights, red-nose grille, bumpers */}
        <polygon className="xsl-beam xsl-anim" points="233,128 300,112 300,156 233,138" fill="#fde68a" />
        <ellipse cx="229" cy="133" rx="4" ry="5" fill="#fde68a" stroke="#f59e0b" strokeWidth="1" />
        <circle className="xsl-nose xsl-anim" cx="233" cy="146" r="7" fill="#f87171" />
        <circle cx="233" cy="146" r="3.5" fill="#ef4444" />
        <rect x="30" y="128" width="4" height="9" rx="1.5" fill="#f87171" />
        <rect x="226" y="150" width="12" height="6" rx="3" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
        <rect x="24" y="148" width="10" height="6" rx="3" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
      </g>

      {/* wheels (stay on the road, spokes spin) */}
      {[74, 192].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="158" r="17" fill="#111827" />
          <circle cx={cx} cy="158" r="9" fill="#cbd5e1" />
          <g className="xsl-spin xsl-anim" stroke="#64748b" strokeWidth="2" strokeLinecap="round">
            <path d={`M${cx - 8} 158 H${cx + 8}`} />
            <path d={`M${cx - 4} ${158 - 7} L${cx + 4} ${158 + 7}`} />
            <path d={`M${cx + 4} ${158 - 7} L${cx - 4} ${158 + 7}`} />
          </g>
          <circle cx={cx} cy="158" r="2.5" fill="#475569" />
        </g>
      ))}
    </g>
  );
}

function SnowyNightScene() {
  // Hill outlines that repeat every 400 units so the scroll loops seamlessly.
  const backHills =
    "M0 196 Q50 150 100 178 Q150 136 200 172 Q250 146 300 180 Q350 140 400 196 " +
    "Q450 150 500 178 Q550 136 600 172 Q650 146 700 180 Q750 140 800 196 L800 232 L0 232 Z";
  const frontHills =
    "M0 206 Q40 182 80 198 Q120 176 160 200 Q200 184 240 198 Q280 178 320 200 Q360 184 400 206 " +
    "Q440 182 480 198 Q520 176 560 200 Q600 184 640 198 Q680 178 720 200 Q760 184 800 206 L800 232 L0 232 Z";

  return (
    <svg
      viewBox="0 0 400 260"
      className="h-auto w-[min(94vw,760px)]"
      // Feather the left/right/bottom edges so the scene melts into the page
      // instead of ending in a hard rectangle.
      style={{
        maskImage:
          "linear-gradient(to right, transparent, #000 14%, #000 86%, transparent), linear-gradient(to bottom, #000 80%, transparent)",
        WebkitMaskImage:
          "linear-gradient(to right, transparent, #000 14%, #000 86%, transparent), linear-gradient(to bottom, #000 80%, transparent)",
        maskComposite: "intersect",
        WebkitMaskComposite: "source-in",
      }}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="xsl-moon-glow">
          <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fef9c3" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="xsl-shoot-tail" x1="0" x2="1">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="1" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </linearGradient>
        <clipPath id="xsl-frame">
          <rect x="0" y="0" width="400" height="260" />
        </clipPath>
      </defs>

      <g clipPath="url(#xsl-frame)">
        {/* moon */}
        <circle className="xsl-moonglow xsl-anim" cx="340" cy="50" r="36" fill="url(#xsl-moon-glow)" />
        <circle cx="340" cy="50" r="17" fill="#fef3c7" />
        <circle cx="334" cy="45" r="3" fill="#fde68a" />
        <circle cx="345" cy="56" r="2.2" fill="#fde68a" />
        <circle cx="347" cy="44" r="1.5" fill="#fde68a" />

        {/* stars */}
        {STARS.map(([x, y, d]) => (
          <Star key={`${x}-${y}`} x={x} y={y} delay={d} />
        ))}

        {/* shooting star */}
        <g className="xsl-shoot xsl-anim">
          <path d="M300 18 L340 2" stroke="url(#xsl-shoot-tail)" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="300" cy="18" r="2.4" fill="#fef3c7" />
        </g>

        {/* far hills (slow) */}
        <g className="xsl-scroll-slow xsl-anim">
          <path d={backHills} className="xsl-hill-back" />
        </g>

        {/* near hills (medium) */}
        <g className="xsl-scroll-mid xsl-anim">
          <path d={frontHills} fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
        </g>

        {/* roadside pines (fast) */}
        <g className="xsl-scroll-fast xsl-anim">
          {[30, 140, 230, 330, 430, 540, 630, 730].map((x, i) => (
            <PineTree key={x} x={x} scale={i % 2 === 0 ? 1 : 0.75} />
          ))}
        </g>

        {/* road */}
        <rect x="0" y="210" width="400" height="7" rx="3" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
        <rect x="0" y="216" width="400" height="44" fill="#475569" />
        <path
          className="xsl-road xsl-anim"
          d="M0 236 H400"
          stroke="#f8fafc"
          strokeWidth="3.5"
          strokeDasharray="22 16"
        />

        {/* the car, cruising in place with a gentle drift */}
        <g transform="translate(62 54)">
          <g className="xsl-drive xsl-anim">
            <SnowmanCar />
          </g>
        </g>
      </g>
    </svg>
  );
}

function SnowmanLoader({ variant }: { variant: LoaderVariant }) {
  const [soundOn, setSoundOn] = React.useState(true);
  const cleanupRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    const on = readSoundPref();
    setSoundOn(on);
    if (on && !hasPlayedThisSession()) {
      cleanupRef.current = startJingle();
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
    if (next) {
      // The click is a user gesture, so this plays right away.
      cleanupRef.current = startJingle();
    } else {
      stopJingle();
    }
  };

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background"
      role="status"
      aria-live="polite"
      // Screen readers still hear what's happening; nothing is shown on screen.
      aria-label={COPY[variant].title}
    >
      <style>{CSS}</style>

      {/* falling snow across the whole screen */}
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

      <SnowyNightScene />

      <button
        type="button"
        onClick={toggleSound}
        aria-pressed={soundOn}
        aria-label={soundOn ? "Mute holiday jingle" : "Play holiday jingle"}
        className="absolute right-4 top-[calc(env(safe-area-inset-top)+1rem)] z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/50 bg-card/80 text-muted-foreground backdrop-blur transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </button>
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