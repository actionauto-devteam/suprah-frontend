"use client";

/* Full-screen workspace loader.
 * A short send-off for 2026, then 2027 arrives under looping fireworks.
 * The year change plays once and holds; fireworks keep looping so a long
 * auth wait still feels alive. prefers-reduced-motion settles on 2027 with
 * the bursts already open. No on-screen status caption — the variant copy
 * is exposed only to assistive tech. Parent layout mounts and unmounts this
 * component; it has no timers of its own.
 */

import type { CSSProperties } from "react";

type LoaderVariant = "preparing" | "reconnecting";

const COPY: Record<LoaderVariant, string> = {
  preparing: "Preparing your workspace",
  reconnecting: "Reconnecting to your workspace",
};

type BurstSize = "sm" | "md" | "lg";

type Burst = {
  id: string;
  x: string;
  y: string;
  light: string;
  dark: string;
  delay: string;
  size: BurstSize;
  /** Hidden on narrow viewports so the sky stays uncrowded. */
  side?: boolean;
};

const BURSTS: Burst[] = [
  { id: "gold-left", x: "16%", y: "18%", light: "#a16207", dark: "#f6c453", delay: "-0.4s", size: "lg" },
  { id: "rose-right", x: "82%", y: "16%", light: "#be123c", dark: "#fb7185", delay: "-1.7s", size: "lg" },
  { id: "emerald", x: "63%", y: "30%", light: "#047857", dark: "#34d399", delay: "-2.35s", size: "md" },
  { id: "sky", x: "28%", y: "33%", light: "#0369a1", dark: "#7dd3fc", delay: "-1.05s", size: "md", side: true },
  { id: "amber", x: "91%", y: "34%", light: "#c2410c", dark: "#fdba74", delay: "-2.05s", size: "sm", side: true },
  { id: "orchid", x: "46%", y: "12%", light: "#a21caf", dark: "#f0abfc", delay: "-0.15s", size: "sm" },
  { id: "champagne", x: "54%", y: "25%", light: "#b45309", dark: "#fde68a", delay: "-2.7s", size: "md" },
];

const EMBERS: Array<{ id: string; x: string; y: string; light: string; dark: string; delay: string; drift: string }> = [
  { id: "e1", x: "18%", y: "22%", light: "#a16207", dark: "#f6c453", delay: "-0.15s", drift: "-18px" },
  { id: "e2", x: "22%", y: "20%", light: "#a16207", dark: "#fde68a", delay: "-0.4s", drift: "22px" },
  { id: "e3", x: "78%", y: "20%", light: "#be123c", dark: "#fb7185", delay: "-1.4s", drift: "16px" },
  { id: "e4", x: "84%", y: "19%", light: "#be123c", dark: "#fecdd3", delay: "-1.65s", drift: "-24px" },
  { id: "e5", x: "60%", y: "32%", light: "#047857", dark: "#34d399", delay: "-2.1s", drift: "12px" },
  { id: "e6", x: "50%", y: "16%", light: "#a21caf", dark: "#f0abfc", delay: "-0.05s", drift: "-10px" },
  { id: "e7", x: "56%", y: "28%", light: "#b45309", dark: "#fde68a", delay: "-2.45s", drift: "20px" },
  { id: "e8", x: "34%", y: "30%", light: "#0369a1", dark: "#7dd3fc", delay: "-0.85s", drift: "-14px" },
];

const RAYS: Record<BurstSize, number> = { lg: 18, md: 14, sm: 12 };

const CSS = `
.ny-root {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: max(1.25rem, env(safe-area-inset-top));
  padding-bottom: max(1.25rem, env(safe-area-inset-bottom));
  --ny-star: color-mix(in oklch, var(--foreground) 62%, #f6c453);
}
.ny-veil {
  background:
    radial-gradient(ellipse 56% 40% at 50% 78%, color-mix(in oklch, var(--primary) 20%, transparent), transparent 70%),
    radial-gradient(ellipse 34% 26% at 16% 16%, color-mix(in oklch, #f6c453 18%, transparent), transparent 72%),
    radial-gradient(ellipse 32% 24% at 84% 14%, color-mix(in oklch, #fb7185 14%, transparent), transparent 72%);
}
.dark .ny-veil {
  background:
    radial-gradient(ellipse 90% 48% at 50% -8%, color-mix(in oklch, #312e81 50%, transparent), transparent 62%),
    radial-gradient(ellipse 70% 42% at 50% 100%, color-mix(in oklch, var(--primary) 32%, transparent), transparent 70%),
    radial-gradient(ellipse 28% 22% at 16% 18%, color-mix(in oklch, #f6c453 24%, transparent), transparent 72%),
    radial-gradient(ellipse 26% 20% at 84% 16%, color-mix(in oklch, #fb7185 20%, transparent), transparent 72%);
}
.ny-stars {
  background-repeat: no-repeat;
  opacity: 0.5;
}
.ny-stars-a {
  background-image:
    radial-gradient(1.2px 1.2px at 7% 12%, var(--ny-star) 98%, transparent),
    radial-gradient(1.5px 1.5px at 13% 28%, var(--ny-star) 98%, transparent),
    radial-gradient(1px 1px at 22% 10%, var(--ny-star) 98%, transparent),
    radial-gradient(1.3px 1.3px at 31% 22%, var(--ny-star) 98%, transparent),
    radial-gradient(1px 1px at 39% 8%, var(--ny-star) 98%, transparent),
    radial-gradient(1.4px 1.4px at 58% 11%, var(--ny-star) 98%, transparent),
    radial-gradient(1px 1px at 70% 8%, var(--ny-star) 98%, transparent),
    radial-gradient(1.2px 1.2px at 76% 24%, var(--ny-star) 98%, transparent),
    radial-gradient(1.5px 1.5px at 88% 12%, var(--ny-star) 98%, transparent),
    radial-gradient(1px 1px at 94% 26%, var(--ny-star) 98%, transparent);
  animation: ny-twinkle 3.8s ease-in-out infinite;
}
.ny-stars-b {
  opacity: 0.32;
  background-image:
    radial-gradient(1px 1px at 11% 18%, var(--ny-star) 98%, transparent),
    radial-gradient(1.2px 1.2px at 26% 15%, var(--ny-star) 98%, transparent),
    radial-gradient(1px 1px at 44% 20%, var(--ny-star) 98%, transparent),
    radial-gradient(1.3px 1.3px at 67% 18%, var(--ny-star) 98%, transparent),
    radial-gradient(1px 1px at 73% 12%, var(--ny-star) 98%, transparent),
    radial-gradient(1.2px 1.2px at 85% 28%, var(--ny-star) 98%, transparent);
  animation: ny-twinkle 4.6s ease-in-out -1.6s infinite;
}
.ny-burst {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: calc(176px * var(--s, 1));
  height: calc(176px * var(--s, 1));
  overflow: visible;
  color: var(--c-light);
  opacity: 0.96;
  transform: translate(-50%, -50%) scale(1);
  transform-origin: center;
  animation: ny-pop 2.8s cubic-bezier(0.16, 0.72, 0.28, 1) infinite;
  animation-delay: var(--d, 0s);
}
.ny-lg { --s: 1.12; }
.ny-md { --s: 0.86; }
.ny-sm { --s: 0.62; }
.dark .ny-burst { color: var(--c-dark); }
.ny-rocket {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: 2px;
  height: 46px;
  margin-left: -1px;
  border-radius: 999px;
  background: linear-gradient(to top, transparent, var(--c-light));
  transform-origin: center bottom;
  opacity: 0;
  animation: ny-rocket 2.8s ease-in infinite;
  animation-delay: var(--d, 0s);
}
.dark .ny-rocket { background: linear-gradient(to top, transparent, var(--c-dark)); }
.ny-ember {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: 4px;
  height: 4px;
  border-radius: 999px;
  background: var(--c-light);
  box-shadow: 0 0 10px 1px var(--c-light);
  opacity: 0;
  animation: ny-ember 2.8s ease-in infinite;
  animation-delay: var(--d, 0s);
}
.dark .ny-ember {
  background: var(--c-dark);
  box-shadow: 0 0 8px var(--c-dark);
}
.ny-stage {
  transform: translateY(7vh);
}
.ny-brand {
  margin: 0 0 0.85rem;
  font-family: var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.48em;
  text-indent: 0.48em;
  color: color-mix(in oklch, var(--primary) 72%, var(--foreground));
}
.dark .ny-brand { color: var(--primary); }
.ny-years,
.ny-caps {
  display: grid;
  place-items: center;
}
.ny-years { position: relative; min-height: clamp(4.5rem, 17vw, 8.5rem); }
.ny-year,
.ny-cap {
  grid-area: 1 / 1;
}
.ny-year {
  font-family: var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif;
  font-size: clamp(4.5rem, 17vw, 8.5rem);
  font-weight: 900;
  line-height: 0.85;
  letter-spacing: -0.065em;
  font-variant-numeric: tabular-nums;
}
.ny-year-out {
  color: color-mix(in oklch, var(--foreground) 72%, transparent);
  animation: ny-out 3.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.ny-year-in { opacity: 0; animation: ny-in 3.4s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.ny-year-fill {
  color: var(--foreground);
  background-position: 0% 0;
  animation: ny-shimmer 3.4s ease forwards;
}
@supports ((-webkit-background-clip: text) or (background-clip: text)) {
  .ny-year-fill {
    background-image: linear-gradient(
      100deg,
      var(--foreground) 0%,
      var(--foreground) 46%,
      #fff6d0 50%,
      var(--foreground) 55%,
      color-mix(in oklch, #f6c453 42%, var(--foreground)) 100%
    );
    background-size: 220% 100%;
    background-position: 0% 0;
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
}
.ny-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  width: min(78vw, 440px);
  aspect-ratio: 1;
  border-radius: 999px;
  border: 1.5px solid color-mix(in oklch, #f6c453 72%, var(--primary));
  box-shadow: 0 0 28px color-mix(in oklch, #f6c453 32%, transparent);
  opacity: 0;
  animation: ny-ring 3.4s ease-out forwards;
}
.ny-caps {
  margin-top: 0.95rem;
  min-height: 1.1rem;
}
.ny-cap {
  font-family: var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.32em;
  text-indent: 0.32em;
  text-transform: uppercase;
  color: color-mix(in oklch, var(--foreground) 58%, transparent);
}
.ny-cap-out { animation: ny-out 3.4s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.ny-cap-in { opacity: 0; animation: ny-in 3.4s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.ny-rule {
  width: min(46vw, 196px);
  height: 2px;
  margin-top: 0.95rem;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, var(--primary), #f6c453, transparent);
  transform: scaleX(0);
  opacity: 0;
  animation: ny-rule 3.4s ease forwards;
}
@keyframes ny-pop {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.18) rotate(0deg); }
  8% { opacity: 1; transform: translate(-50%, -50%) scale(0.7) rotate(4deg); }
  26% { opacity: 1; transform: translate(-50%, -50%) scale(1) rotate(8deg); }
  58% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.04) rotate(12deg); }
  80% { opacity: 0; transform: translate(-50%, -50%) scale(1.08) rotate(14deg); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(0.24) rotate(14deg); }
}
@keyframes ny-rocket {
  0% { opacity: 0; transform: translateY(64px) scaleY(0.35); }
  7% { opacity: 0.95; }
  24% { opacity: 0; transform: translateY(0) scaleY(1); }
  100% { opacity: 0; transform: translateY(0) scaleY(1); }
}
@keyframes ny-ember {
  0%, 30% { opacity: 0; transform: translate3d(0, 0, 0); }
  42% { opacity: 0.9; }
  100% { opacity: 0; transform: translate3d(var(--drift), 24vh, 0); }
}
@keyframes ny-twinkle {
  0%, 100% { opacity: 0.38; }
  50% { opacity: 0.72; }
}
@keyframes ny-out {
  0%, 32% { opacity: 1; transform: translateY(0) scale(1); }
  54%, 100% { opacity: 0; transform: translateY(-2.15rem) scale(0.94); }
}
@keyframes ny-in {
  0%, 38% { opacity: 0; transform: translateY(1.45rem) scale(0.9); }
  62% { opacity: 1; transform: translateY(0) scale(1); }
  74% { opacity: 1; transform: translateY(0) scale(1.03); }
  88%, 100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes ny-shimmer {
  0%, 48% { background-position: 100% 0; }
  76%, 100% { background-position: 0% 0; }
}
@keyframes ny-ring {
  0%, 44% { opacity: 0; transform: translate(-50%, -50%) scale(0.32); }
  54% { opacity: 0.8; transform: translate(-50%, -50%) scale(0.72); }
  80%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.45); }
}
@keyframes ny-rule {
  0%, 58% { opacity: 0; transform: scaleX(0); }
  78%, 100% { opacity: 1; transform: scaleX(1); }
}
@media (max-width: 640px) {
  .ny-side { display: none; }
  .ny-lg { --s: 0.72; }
  .ny-md { --s: 0.58; }
  .ny-sm { --s: 0.46; }
  .ny-stage { transform: translateY(5vh); }
  .ny-cap { letter-spacing: 0.22em; text-indent: 0.22em; }
}
@media (max-height: 520px) {
  .ny-stage { transform: translateY(2vh); }
  .ny-year { font-size: clamp(3.25rem, 14vw, 4.75rem); }
  .ny-years { min-height: clamp(3.25rem, 14vw, 4.75rem); }
  .ny-burst { --s: 0.62; }
}
@media (prefers-reduced-motion: reduce) {
  .ny-anim { animation: none !important; }
  .ny-year-out,
  .ny-cap-out,
  .ny-rocket,
  .ny-ember,
  .ny-ring { display: none !important; }
  .ny-year-in,
  .ny-cap-in { opacity: 1 !important; transform: none !important; }
  .ny-burst { opacity: 0.95 !important; transform: translate(-50%, -50%) scale(1) !important; }
  .ny-rule { opacity: 1 !important; transform: scaleX(1) !important; }
  .ny-stars-a { opacity: 0.5 !important; }
  .ny-stars-b { opacity: 0.32 !important; }
}
`;

function burstVars(item: { x: string; y: string; light: string; dark: string; delay: string; drift?: string }): CSSProperties {
  return {
    "--x": item.x,
    "--y": item.y,
    "--c-light": item.light,
    "--c-dark": item.dark,
    "--d": item.delay,
    "--drift": item.drift ?? "0px",
  } as CSSProperties;
}

function FireworkBurst({ burst }: { burst: Burst }) {
  const rays = RAYS[burst.size];
  return (
    <svg
      viewBox="-50 -50 100 100"
      className={`ny-burst ny-anim ny-${burst.size}${burst.side ? " ny-side" : ""}`}
      style={burstVars(burst)}
      aria-hidden="true"
      focusable="false"
    >
      <circle r="34" fill="currentColor" opacity="0.2" />
      {Array.from({ length: rays }, (_, index) => {
        const long = index % 2 === 0;
        const length = long ? 46 : 30;
        return (
          <g key={index} transform={`rotate(${(360 / rays) * index})`}>
            <line
              x1="0"
              y1="0"
              x2="0"
              y2={-length}
              stroke="currentColor"
              strokeWidth={long ? 2 : 1.25}
              strokeLinecap="round"
              opacity={long ? 1 : 0.72}
            />
            <circle cx="0" cy={-Math.round(length * 0.62)} r={long ? 1.15 : 0.85} fill="currentColor" opacity="0.85" />
            <circle cx="0" cy={-length} r={long ? 1.9 : 1.3} fill="currentColor" />
          </g>
        );
      })}
      <circle r="7" fill="white" opacity="0.9" />
      <circle r="3.2" fill="currentColor" />
    </svg>
  );
}

export function PunchLoader({ variant = "preparing" }: { variant?: LoaderVariant }) {
  return (
    <div
      className="ny-root relative flex items-center justify-center overflow-hidden bg-background px-5 text-foreground"
      role="status"
      aria-live="polite"
      aria-label={COPY[variant]}
    >
      <style>{CSS}</style>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="ny-veil absolute inset-0" />
        <div className="ny-stars ny-stars-a ny-anim absolute inset-0" />
        <div className="ny-stars ny-stars-b ny-anim absolute inset-0" />
        {BURSTS.map((burst) => (
          <span
            key={`${burst.id}-rocket`}
            className={`ny-rocket ny-anim${burst.side ? " ny-side" : ""}`}
            style={burstVars(burst)}
          />
        ))}
        {BURSTS.map((burst) => (
          <FireworkBurst key={burst.id} burst={burst} />
        ))}
        {EMBERS.map((ember) => (
          <span
            key={ember.id}
            className={`ny-ember ny-anim${ember.id === "e8" ? " ny-side" : ""}`}
            style={burstVars(ember)}
          />
        ))}
      </div>

      <div className="ny-stage relative z-10 flex flex-col items-center text-center" aria-hidden="true">
        <p className="ny-brand">SUPRAH</p>
        <div className="ny-years">
          <span className="ny-ring ny-anim" />
          <span className="ny-year ny-year-out ny-anim">2026</span>
          <span className="ny-year ny-year-in ny-anim">
            <span className="ny-year-fill ny-anim">2027</span>
          </span>
        </div>
        <div className="ny-caps">
          <span className="ny-cap ny-cap-out ny-anim">Thank you</span>
          <span className="ny-cap ny-cap-in ny-anim">Happy New Year</span>
        </div>
        <div className="ny-rule ny-anim" />
      </div>
    </div>
  );
}

export default PunchLoader;
