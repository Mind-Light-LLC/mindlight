import React from 'react';

/**
 * StandardFigure — small animated diagrams for the privacy standards cards.
 *
 * Each figure states its card's promise visually and animates while the card
 * is hovered or focused (driven by `.std-card:hover` / `:focus-within`, so a
 * keyboard user gets the same motion). All motion stops under
 * prefers-reduced-motion; the resting frame reads on its own.
 */

export type FigureKind = 'profiling' | 'ledger' | 'training' | 'consent' | 'erase' | 'keys';

const INK = '#2b2416';
const INK_SOFT = 'rgba(43, 36, 22, 0.45)';
const GOLD = '#D4AF37';
const GOLD_SOFT = 'rgba(212, 175, 55, 0.16)';

export const FIGURE_CSS = `
  .sfig-dot, .sfig-gate, .sfig-pulse, .sfig-bounce {
    transform-box: fill-box;
    transform-origin: center;
  }
  @media (prefers-reduced-motion: no-preference) {
    .std-card:hover .sfig-dot,
    .std-card:focus-within .sfig-dot {
      animation: sfig-jiggle 1.4s ease-in-out infinite;
    }
    .std-card:hover .sfig-pulse,
    .std-card:focus-within .sfig-pulse {
      animation: sfig-pulse 1.2s ease-in-out infinite;
    }
    .std-card:hover .sfig-bounce,
    .std-card:focus-within .sfig-bounce {
      animation: sfig-bounce 1.6s ease-in-out infinite;
    }
    .std-card:hover .sfig-gate,
    .std-card:focus-within .sfig-gate {
      animation: sfig-gate 2.2s ease-in-out infinite;
    }
    .std-card:hover .sfig-walker,
    .std-card:focus-within .sfig-walker {
      animation: sfig-walk 2.2s ease-in-out infinite;
    }
    .std-card:hover .sfig-sweep,
    .std-card:focus-within .sfig-sweep {
      animation: sfig-sweep 2s ease-in-out infinite;
    }
    .std-card:hover .sfig-fade,
    .std-card:focus-within .sfig-fade {
      animation: sfig-fade 2s ease-in-out infinite;
    }
  }
  @keyframes sfig-jiggle {
    0%, 100% { transform: translate(0, 0); }
    30% { transform: translate(5px, -2px); }
    55% { transform: translate(-1px, 1px); }
  }
  @keyframes sfig-pulse {
    0%, 100% { stroke-opacity: 0.55; }
    50% { stroke-opacity: 1; }
  }
  @keyframes sfig-bounce {
    0%, 100% { transform: translateX(0); }
    45% { transform: translateX(30px); }
    60% { transform: translateX(30px); }
  }
  @keyframes sfig-gate {
    0%, 20%, 100% { transform: rotate(0deg); }
    45%, 75% { transform: rotate(-55deg); }
  }
  @keyframes sfig-walk {
    0%, 20% { transform: translateX(0); }
    55%, 75% { transform: translateX(66px); }
    100% { transform: translateX(66px); opacity: 0; }
  }
  @keyframes sfig-sweep {
    0%, 100% { transform: translateX(0); }
    45%, 65% { transform: translateX(-42px); }
  }
  @keyframes sfig-fade {
    0%, 15% { opacity: 1; }
    55%, 75% { opacity: 0.08; }
    100% { opacity: 1; }
  }
`;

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

/** Data stays inside the boundary; the way out is crossed off. */
const ProfilingFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    <circle cx="58" cy="40" r="30" strokeDasharray="1 6" />
    <circle cx="58" cy="40" r="30" strokeOpacity="0.25" />
    <g fill={GOLD} stroke={GOLD}>
      <circle className="sfig-dot" cx="48" cy="34" r="5" fillOpacity="0.3" />
      <circle
        className="sfig-dot"
        cx="66"
        cy="44"
        r="5"
        fillOpacity="0.3"
        style={{ animationDelay: '0.2s' }}
      />
      <circle
        className="sfig-dot"
        cx="54"
        cy="52"
        r="4"
        fillOpacity="0.3"
        style={{ animationDelay: '0.4s' }}
      />
    </g>
    <path d="M 96 40 L 138 40" stroke={INK_SOFT} strokeDasharray="3 6" />
    <path d="M 133 34 L 128 40 L 133 46" stroke={INK_SOFT} strokeWidth="1.6" />
    <g strokeWidth="2.4">
      <path d="M 148 30 L 168 50" />
      <path d="M 168 30 L 148 50" />
    </g>
  </svg>
);

/** Phil reaches only the active ledger; the private sandbox stays sealed. */
const LedgerFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* Phil */}
    <circle cx="100" cy="14" r="7" stroke={GOLD} fill={GOLD_SOFT} />
    {/* live line to the mission ledger */}
    <path
      className="sfig-pulse"
      d="M 94 19 C 76 30, 62 40, 52 50"
      stroke={GOLD}
      strokeWidth="2.2"
    />
    {/* severed line to the sandbox */}
    <path d="M 106 19 C 124 30, 138 40, 148 50" stroke={INK_SOFT} strokeDasharray="3 6" />
    <g strokeWidth="2" stroke={INK}>
      <path d="M 122 28 L 132 38" />
      <path d="M 132 28 L 122 38" />
    </g>
    {/* mission ledger (open book) */}
    <g>
      <path
        d="M 18 54 C 28 48, 42 48, 52 54 C 62 48, 76 48, 86 54 L 86 72 C 76 66, 62 66, 52 72 C 42 66, 28 66, 18 72 Z"
        fill={GOLD_SOFT}
        stroke={GOLD}
      />
      <path d="M 52 54 L 52 72" stroke={GOLD} strokeWidth="1.6" />
    </g>
    {/* private sandbox (locked box) */}
    <g>
      <rect x="126" y="52" width="52" height="22" rx="5" />
      <path d="M 145 52 L 145 46 C 145 41, 159 41, 159 46 L 159 52" strokeWidth="1.8" />
      <circle cx="152" cy="63" r="2.4" fill={INK} />
    </g>
  </svg>
);

/** Data heads toward the model, hits the retention wall, and comes home. */
const TrainingFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* your workspace */}
    <rect x="14" y="26" width="52" height="28" rx="8" fill={GOLD_SOFT} stroke={GOLD} />
    {/* the model */}
    <rect x="140" y="26" width="46" height="28" rx="8" strokeOpacity="0.5" />
    <circle cx="156" cy="40" r="3" strokeOpacity="0.5" />
    <circle cx="170" cy="40" r="3" strokeOpacity="0.5" />
    {/* retention wall */}
    <path d="M 116 16 L 116 64" strokeWidth="2.6" />
    <path d="M 110 22 L 122 22 M 110 58 L 122 58" strokeWidth="1.6" strokeOpacity="0.6" />
    {/* the data packet: reaches the wall, comes back */}
    <circle
      className="sfig-bounce"
      cx="76"
      cy="40"
      r="6"
      fill={GOLD}
      fillOpacity="0.35"
      stroke={GOLD}
    />
    <path d="M 70 40 L 106 40" stroke={INK_SOFT} strokeDasharray="3 5" />
  </svg>
);

/** The action waits at the gate until your approval lifts it. */
const ConsentFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* path */}
    <path d="M 12 56 L 188 56" stroke={INK_SOFT} />
    {/* the pending action */}
    <circle
      className="sfig-walker"
      cx="52"
      cy="56"
      r="6"
      fill={GOLD}
      fillOpacity="0.35"
      stroke={GOLD}
    />
    {/* gate post + arm (lifts on hover) */}
    <path d="M 104 56 L 104 34" strokeWidth="2.6" />
    <g className="sfig-gate" style={{ transformOrigin: '104px 36px' }}>
      <path d="M 104 36 L 150 36" strokeWidth="2.6" />
      <path
        d="M 112 36 L 112 42 M 126 36 L 126 42 M 140 36 L 140 42"
        strokeWidth="1.4"
        strokeOpacity="0.6"
      />
    </g>
    {/* your approval */}
    <circle cx="104" cy="16" r="10" stroke={GOLD} fill={GOLD_SOFT} />
    <path d="M 99 16 L 103 20 L 110 12" stroke={GOLD} strokeWidth="2.2" />
  </svg>
);

/**
 * The eraser sweeps the record clean, and the envelope says erasure starts when you ask.
 * The clock that used to sit here read as a deletion SLA we do not have; if the
 * account-erasure worker ships with a real window, a clock can come back and mean something.
 */
const EraseFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* the record */}
    <rect x="24" y="14" width="66" height="52" rx="7" />
    <path className="sfig-fade" d="M 34 28 L 78 28" strokeOpacity="0.7" />
    <path
      className="sfig-fade"
      d="M 34 40 L 72 40"
      strokeOpacity="0.7"
      style={{ animationDelay: '0.15s' }}
    />
    <path
      className="sfig-fade"
      d="M 34 52 L 76 52"
      strokeOpacity="0.7"
      style={{ animationDelay: '0.3s' }}
    />
    {/* gold eraser, sweeping across on hover */}
    <g className="sfig-sweep">
      <rect
        x="96"
        y="32"
        width="22"
        height="14"
        rx="4"
        fill={GOLD_SOFT}
        stroke={GOLD}
        strokeWidth="2.2"
      />
    </g>
    {/* the request: erasure starts when you ask, so the glyph is an envelope, not a clock */}
    <rect x="142" y="27" width="38" height="26" rx="4" stroke={GOLD} fill={GOLD_SOFT} />
    <path d="M 142 31 L 161 44 L 180 31" stroke={GOLD} strokeWidth="2.2" />
  </svg>
);

/** Your key, your record: the gold key slides home on hover. */
const KeysFigure = (): JSX.Element => (
  <svg {...SVG_PROPS}>
    {/* gold key */}
    <g className="sfig-bounce" stroke={GOLD} strokeWidth="2.2">
      <circle cx="30" cy="40" r="9" fill={GOLD_SOFT} />
      <path d="M 39 40 L 76 40" />
      <path d="M 62 40 L 62 48 M 71 40 L 71 46" />
    </g>
    {/* your record, locked to everyone but you */}
    <rect x="118" y="18" width="64" height="44" rx="9" />
    <circle cx="150" cy="36" r="6" strokeWidth="2.2" />
    <path d="M 150 41 L 150 50" strokeWidth="2.2" />
  </svg>
);

const FIGURES: Record<FigureKind, () => JSX.Element> = {
  profiling: ProfilingFigure,
  ledger: LedgerFigure,
  training: TrainingFigure,
  consent: ConsentFigure,
  erase: EraseFigure,
  keys: KeysFigure,
};

const StandardFigure = ({ kind }: { kind: FigureKind }): JSX.Element => {
  const Figure = FIGURES[kind];
  return <Figure />;
};

export default StandardFigure;
