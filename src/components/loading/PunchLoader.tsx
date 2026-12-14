"use client";

/* Full-screen workspace loader.
 * Punch, a baby macaque, toddles while dragging his orangutan plush, then
 * pauses to hug it. One 8s CSS loop; the un-animated pose (and
 * prefers-reduced-motion) is the hug. No on-screen caption — the status
 * text is exposed only to assistive tech. Original SVG, no photos or marks.
 */

type LoaderVariant = "preparing" | "reconnecting";

const COPY: Record<LoaderVariant, string> = {
  preparing: "Preparing your workspace",
  reconnecting: "Reconnecting to your workspace",
};

const CSS = `
.ptl-bob { transform-box: view-box; transform-origin: 300px 246px; transform: translateY(-3px) rotate(-4deg); animation: ptl-bob 8s linear infinite; }
.ptl-head { transform-box: fill-box; transform-origin: 60% 70%; transform: rotate(-16deg); animation: ptl-head 8s linear infinite; }
.ptl-ear { transform-box: fill-box; transform-origin: 70% 50%; transform: rotate(0deg); animation: ptl-ear 8s linear infinite; }
.ptl-tail { transform-box: fill-box; transform-origin: 100% 80%; transform: rotate(4deg); animation: ptl-tail 8s linear infinite; }
.ptl-leg-n { transform-box: fill-box; transform-origin: 8px 0; transform: rotate(4deg); animation: ptl-leg-n 8s linear infinite; }
.ptl-foot-n { transform-box: fill-box; transform-origin: 0% 50%; transform: rotate(-4deg); animation: ptl-foot-n 8s linear infinite; }
.ptl-leg-f { transform-box: fill-box; transform-origin: 8px 0; transform: rotate(-3deg); animation: ptl-leg-f 8s linear infinite; }
.ptl-foot-f { transform-box: fill-box; transform-origin: 0% 50%; transform: rotate(3deg); animation: ptl-foot-f 8s linear infinite; }
.ptl-arm-f { transform-box: fill-box; transform-origin: 8px 0; transform: rotate(18deg); animation: ptl-arm-f 8s linear infinite; }
.ptl-arm-n { transform-box: fill-box; transform-origin: 8px 0; transform: rotate(-48deg); animation: ptl-arm-n 8s linear infinite; }
.ptl-plush { transform-box: view-box; transform-origin: 210px 190px; transform: translate(46px, -28px) rotate(8deg); animation: ptl-plush 8s linear infinite; }
.ptl-flop { transform-box: fill-box; transform-origin: 80% 0%; transform: rotate(10deg); animation: ptl-flop 8s linear infinite; }
.ptl-eye { transform-box: fill-box; transform-origin: 50% 50%; animation: ptl-blink 8s linear infinite; }
.ptl-heart { transform-box: fill-box; transform-origin: center; opacity: 0.95; animation: ptl-heart 8s linear infinite; }
.ptl-ground { animation: ptl-ground 8s linear infinite; }

@keyframes ptl-bob {
  0%, 7.5%, 15%, 22.5%, 30%, 37.5%, 45%, 52.5%, 60%, 100% { transform: translateY(0) rotate(6deg); animation-timing-function: ease-in-out; }
  3.75%, 11.25%, 18.75%, 26.25%, 33.75%, 41.25%, 48.75%, 56.25% { transform: translateY(-8px) rotate(4deg); animation-timing-function: ease-in-out; }
  68%, 86% { transform: translateY(-3px) rotate(-4deg); }
}
@keyframes ptl-head {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(6deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(-5deg); animation-timing-function: ease-in-out; }
  68%, 86% { transform: rotate(-16deg); }
}
@keyframes ptl-ear {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(-8deg); }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(12deg); }
  80% { transform: rotate(2deg); }
}
@keyframes ptl-tail {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(-18deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(20deg); animation-timing-function: ease-in-out; }
  80% { transform: rotate(6deg); }
}
@keyframes ptl-leg-n {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(38deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(-36deg); animation-timing-function: ease-in-out; }
  64%, 90% { transform: rotate(4deg); }
}
@keyframes ptl-foot-n {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(-38deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(36deg); animation-timing-function: ease-in-out; }
  64%, 90% { transform: rotate(-4deg); }
}
@keyframes ptl-leg-f {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(-34deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(36deg); animation-timing-function: ease-in-out; }
  64%, 90% { transform: rotate(-2deg); }
}
@keyframes ptl-foot-f {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(34deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(-36deg); animation-timing-function: ease-in-out; }
  64%, 90% { transform: rotate(2deg); }
}
@keyframes ptl-arm-f {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(32deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(-36deg); animation-timing-function: ease-in-out; }
  68%, 86% { transform: rotate(18deg); }
}
@keyframes ptl-arm-n {
  0%, 15%, 30%, 45%, 60%, 100% { transform: rotate(-62deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(-78deg); animation-timing-function: ease-in-out; }
  68%, 86% { transform: rotate(-48deg); }
}
@keyframes ptl-plush {
  0%, 15%, 30%, 45%, 60%, 100% { transform: translate(18px, 4px) rotate(-3deg); animation-timing-function: ease-in-out; }
  7.5%, 22.5%, 37.5%, 52.5% { transform: translate(2px, 14px) rotate(7deg); animation-timing-function: ease-in-out; }
  68%, 86% { transform: translate(46px, -28px) rotate(8deg); }
}
@keyframes ptl-flop {
  0%, 60%, 100% { transform: rotate(0deg); }
  7.5%, 22.5%, 37.5%, 52.5% { transform: rotate(-14deg); }
  80% { transform: rotate(18deg); }
}
@keyframes ptl-blink {
  0%, 7%, 11%, 42%, 46%, 78%, 82%, 100% { transform: scaleY(1); }
  9%, 44%, 80% { transform: scaleY(0.08); }
}
@keyframes ptl-heart {
  0%, 66%, 96%, 100% { opacity: 0; transform: translateY(8px) scale(0.5); }
  78% { opacity: 0; transform: translateY(0) scale(0.7); }
  86% { opacity: 1; transform: translateY(-18px) scale(1); }
  94% { opacity: 0; transform: translateY(-34px) scale(0.8); }
}
@keyframes ptl-ground {
  0% { stroke-dashoffset: 0; }
  60% { stroke-dashoffset: -192; }
  66% { stroke-dashoffset: -208; }
  88% { stroke-dashoffset: -208; }
  100% { stroke-dashoffset: -256; }
}
@media (prefers-reduced-motion: reduce) {
  .ptl-anim { animation: none !important; }
}
`;

export function PunchLoader({ variant = "preparing" }: { variant?: LoaderVariant }) {
  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background"
      role="status"
      aria-live="polite"
      aria-label={COPY[variant]}
    >
      <style>{CSS}</style>
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(ellipse 48% 42% at 50% 58%, color-mix(in oklch, var(--primary) 28%, transparent), transparent 70%)",
        }}
      />
      <svg
        viewBox="0 0 480 300"
        className="relative h-auto w-[min(94vw,560px)]"
        aria-hidden="true"
        focusable="false"
      >
        <ellipse cx="250" cy="262" rx="150" ry="14" fill="#03110c" opacity="0.28" />
        <path
          className="ptl-ground ptl-anim"
          d="M-20 252 H520"
          stroke="#3d8f68"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="8 24"
          opacity="0.75"
        />

        <g className="ptl-bob ptl-anim">
          <g transform="translate(236,186)">
            <g className="ptl-leg-f ptl-anim">
              <path d="M8 0 V54" stroke="#6d5342" strokeWidth="16" strokeLinecap="butt" />
              <circle cx="8" cy="0" r="8" fill="#6d5342" />
              <g className="ptl-foot-f ptl-anim">
                <ellipse cx="22" cy="54" rx="14" ry="7.5" fill="#5a4334" />
              </g>
            </g>
          </g>

          <g className="ptl-tail ptl-anim">
            <path d="M232 156 Q206 136 218 108" stroke="#8d6d56" strokeWidth="8" strokeLinecap="round" />
          </g>

          <g transform="translate(268,150)">
            <g className="ptl-arm-f ptl-anim">
              <path d="M7 0 V46" stroke="#7a5c49" strokeWidth="14" strokeLinecap="butt" />
              <circle cx="7" cy="0" r="7" fill="#7a5c49" />
              <circle cx="7" cy="50" r="8" fill="#f4b8a8" />
            </g>
          </g>

          <ellipse cx="262" cy="172" rx="30" ry="36" fill="#8f7058" />
          <ellipse cx="270" cy="182" rx="15" ry="18" fill="#c9aa90" />

          <g className="ptl-head ptl-anim">
            <circle cx="248" cy="108" r="10" fill="#a4846a" />
            <circle cx="286" cy="96" r="9" fill="#7a5c48" />
            <circle cx="274" cy="118" r="36" fill="#8f7058" />
            <g className="ptl-ear ptl-anim">
              <circle cx="246" cy="112" r="12" fill="#7a5c48" />
              <circle cx="246" cy="112" r="7" fill="#f3b3a4" />
            </g>
            <ellipse cx="294" cy="126" rx="19" ry="17" fill="#f6c0b2" />
            <g className="ptl-eye ptl-anim">
              <ellipse cx="290" cy="120" rx="6" ry="6.8" fill="#2b231e" />
              <circle cx="288" cy="117.6" r="2" fill="#fff" />
            </g>
            <ellipse cx="308" cy="132" rx="3.4" ry="2.5" fill="#e3928c" />
            <path d="M280 140 Q292 150 308 140" stroke="#d48980" strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="276" cy="136" rx="5.5" ry="3.2" fill="#ef8f90" opacity="0.45" />
          </g>

          <g transform="translate(258,190)">
            <g className="ptl-leg-n ptl-anim">
              <path d="M8 0 V54" stroke="#8f7058" strokeWidth="17" strokeLinecap="butt" />
              <circle cx="8" cy="0" r="8" fill="#8f7058" />
              <g className="ptl-foot-n ptl-anim">
                <ellipse cx="23" cy="54" rx="15" ry="8" fill="#6a5040" />
              </g>
            </g>
          </g>

          <g className="ptl-plush ptl-anim">
            <g className="ptl-flop ptl-anim">
              <path d="M150 188 C112 210 96 236 108 258" stroke="#d26528" strokeWidth="16" strokeLinecap="round" />
              <circle cx="112" cy="264" r="11" fill="#ef7d38" />
              <ellipse cx="110" cy="266" rx="6" ry="4.2" fill="#ffe0c4" />
            </g>
            <ellipse cx="158" cy="248" rx="16" ry="8" fill="#c4551c" />
            <ellipse cx="196" cy="252" rx="15" ry="8" fill="#d26528" />
            <ellipse cx="178" cy="204" rx="48" ry="40" fill="#f08a3e" />
            <ellipse cx="174" cy="216" rx="26" ry="22" fill="#ffe0c4" />
            <path d="M178 172 V240" stroke="#a8481c" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.75" />
            <path d="M214 168 C232 160 244 156 252 154" stroke="#e27832" strokeWidth="14" strokeLinecap="round" />
            <circle cx="254" cy="154" r="10" fill="#f4a05a" />
            <circle cx="256" cy="154" r="6" fill="#ffe0c4" />
            <circle cx="210" cy="150" r="34" fill="#f39a4e" />
            <circle cx="182" cy="152" r="11" fill="#d26528" />
            <circle cx="182" cy="152" r="6.5" fill="#f6c7a2" />
            <ellipse cx="226" cy="156" rx="17" ry="15" fill="#ffe0c4" />
            <ellipse cx="198" cy="122" rx="6.5" ry="10" fill="#e27832" transform="rotate(-16 198 122)" />
            <ellipse cx="212" cy="116" rx="6.5" ry="11" fill="#f08a3e" />
            <ellipse cx="226" cy="122" rx="6" ry="9" fill="#f6b06a" transform="rotate(16 226 122)" />
            <ellipse cx="224" cy="152" rx="3.8" ry="4.6" fill="#5c3218" />
            <circle cx="223" cy="150.5" r="1.3" fill="#fff" />
            <ellipse cx="238" cy="162" rx="4.2" ry="3" fill="#f0c4a6" />
            <path d="M216 168 Q228 176 240 166" stroke="#b5643c" strokeWidth="1.7" strokeLinecap="round" />
            <ellipse cx="198" cy="138" rx="7" ry="4" fill="#fff" opacity="0.2" transform="rotate(-28 198 138)" />
          </g>

          <g transform="translate(236,156)">
            <g className="ptl-arm-n ptl-anim">
              <path d="M7 0 V52" stroke="#7a5c49" strokeWidth="15" strokeLinecap="butt" />
              <circle cx="7" cy="0" r="7.5" fill="#7a5c49" />
              <circle cx="7" cy="56" r="9.5" fill="#f4b8a8" />
            </g>
          </g>

          <g className="ptl-heart ptl-anim">
            <path
              fill="#fb7185"
              d="M0 7.2C0 3.4 2.6 1 5.4 1c1.5 0 2.8.7 3.6 1.8C9.8 1.7 11.1 1 12.6 1 15.4 1 18 3.4 18 7.2c0 4.2-4.6 7.6-9 11.3C4.6 14.8 0 11.4 0 7.2z"
              transform="translate(332 78) scale(1.35)"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}

export default PunchLoader;
