import React from 'react';

/**
 * TrustFigures — animated mini-diagrams for the Why Trust Us pillar cards.
 * Reuses the sfig-* hover animation classes from the privacy standards
 * (FIGURE_CSS is injected by the page), driven by `.std-card:hover` /
 * `:focus-within` on the shared StandardCard.
 */

const INK = '#2b2416';
const INK_SOFT = 'rgba(43, 36, 22, 0.45)';
const GOLD = '#D4AF37';
const GOLD_SOFT = 'rgba(212, 175, 55, 0.16)';

const SVG_PROPS = {
  viewBox: '0 0 200 80',
  width: '100%',
  style: { maxWidth: '210px', height: 'auto', display: 'block' } as React.CSSProperties,
  fill: 'none',
  stroke: INK,
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

/** Scattered tools on the left; one workspace holding everything on the right. */
export const SilosFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* the usual scatter */}
    <g strokeOpacity="0.6">
      <rect className="sfig-dot" x="12" y="10" width="26" height="18" rx="4" />
      <rect
        className="sfig-dot"
        x="50"
        y="26"
        width="26"
        height="18"
        rx="4"
        style={{ animationDelay: '0.15s' }}
      />
      <rect
        className="sfig-dot"
        x="14"
        y="48"
        width="26"
        height="18"
        rx="4"
        style={{ animationDelay: '0.3s' }}
      />
    </g>
    {/* links that never quite connect */}
    <path d="M 38 22 L 48 30" stroke={INK_SOFT} strokeDasharray="2 5" />
    <path d="M 40 54 L 50 42" stroke={INK_SOFT} strokeDasharray="2 5" />
    <path d="M 86 40 L 112 40" stroke={INK_SOFT} strokeDasharray="3 6" />
    <path d="M 107 34 L 113 40 L 107 46" strokeWidth="1.8" stroke={INK_SOFT} />
    {/* one workspace */}
    <rect x="122" y="14" width="64" height="52" rx="10" stroke={GOLD} fill={GOLD_SOFT} />
    <g fill={GOLD} stroke={GOLD}>
      <circle cx="140" cy="32" r="4" fillOpacity="0.35" />
      <circle cx="168" cy="32" r="4" fillOpacity="0.35" />
      <circle cx="140" cy="50" r="4" fillOpacity="0.35" />
      <circle cx="168" cy="50" r="4" fillOpacity="0.35" />
    </g>
    <path
      d="M 140 32 L 168 32 M 140 32 L 140 50 M 168 32 L 140 50 M 168 32 L 168 50"
      stroke={GOLD}
      strokeWidth="1.2"
      strokeOpacity="0.5"
    />
  </svg>
);

/** Capability ships with the model; your workspace supplies context at read time. */
export const ContextFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* the model, already capable */}
    <rect x="14" y="8" width="52" height="24" rx="8" strokeOpacity="0.5" />
    <circle cx="32" cy="20" r="3" strokeOpacity="0.5" />
    <circle cx="48" cy="20" r="3" strokeOpacity="0.5" />
    {/* your workspace, the context */}
    <rect x="14" y="48" width="52" height="24" rx="8" stroke={GOLD} fill={GOLD_SOFT} />
    {/* both feed the task */}
    <path d="M 66 20 C 96 22, 118 30, 136 36" stroke={INK_SOFT} strokeDasharray="3 5" />
    <path
      d="M 66 60 C 96 58, 118 50, 136 44"
      stroke={GOLD}
      strokeDasharray="3 5"
      strokeOpacity="0.7"
    />
    {/* the finished task */}
    <circle cx="152" cy="40" r="14" stroke={GOLD} fill={GOLD_SOFT} />
    <path d="M 145 40 L 150 45 L 160 33" stroke={GOLD} strokeWidth="2.4" />
    {/* nothing flows back into the model */}
    <path
      d="M 140 28 C 120 18, 100 14, 80 13"
      stroke={INK_SOFT}
      strokeWidth="1.4"
      strokeDasharray="2 5"
    />
    <g strokeWidth="2">
      <path d="M 104 8 L 114 18" />
      <path d="M 114 8 L 104 18" />
    </g>
    {/* context packet travels on hover */}
    <circle
      className="sfig-walker"
      cx="76"
      cy="58"
      r="5"
      fill={GOLD}
      fillOpacity="0.35"
      stroke={GOLD}
    />
  </svg>
);

/** One teammate, many governed actions: the harness fans out and pulses. */
export const HarnessFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* Phil */}
    <circle cx="28" cy="40" r="9" stroke={GOLD} fill={GOLD_SOFT} />
    {/* harness branches */}
    <path
      className="sfig-pulse"
      d="M 37 36 C 66 24, 92 20, 116 18"
      stroke={GOLD}
      strokeWidth="1.8"
    />
    <path
      className="sfig-pulse"
      d="M 37 40 C 66 40, 92 40, 116 40"
      stroke={GOLD}
      strokeWidth="1.8"
      style={{ animationDelay: '0.2s' }}
    />
    <path
      className="sfig-pulse"
      d="M 37 44 C 66 56, 92 60, 116 62"
      stroke={GOLD}
      strokeWidth="1.8"
      style={{ animationDelay: '0.4s' }}
    />
    {/* governed actions, each with its approval mark */}
    <g>
      <rect x="120" y="8" width="66" height="18" rx="6" strokeOpacity="0.6" />
      <path d="M 128 17 L 131 20 L 137 13" stroke={GOLD} strokeWidth="2" />
      <rect x="120" y="31" width="66" height="18" rx="6" strokeOpacity="0.6" />
      <path d="M 128 40 L 131 43 L 137 36" stroke={GOLD} strokeWidth="2" />
      <rect x="120" y="54" width="66" height="18" rx="6" strokeOpacity="0.6" />
      <path d="M 128 63 L 131 66 L 137 59" stroke={GOLD} strokeWidth="2" />
    </g>
    {/* action text hints */}
    <path
      d="M 144 17 L 176 17 M 144 40 L 170 40 M 144 63 L 178 63"
      stroke={INK_SOFT}
      strokeWidth="1.4"
    />
  </svg>
);
