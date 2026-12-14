import React, { useId } from 'react';

type PhilBrandMarkProps = {
  /** Total width of mark + wordmark row (px). */
  size?: 'sm' | 'md';
};

/**
 * Inline mark for Phil — workshop (build, craft) + lighthouse (guidance, signal).
 * Symbol: warm workshop base, stone tower, lantern glow, and a soft beam to the side.
 * Tuned for ~32–40px; contrast holds on light and dark header backgrounds.
 */
export function PhilBrandMark({ size = 'md' }: PhilBrandMarkProps) {
  const markPx = size === 'sm' ? 30 : 36;
  const fontSize = size === 'sm' ? '0.68rem' : '0.78rem';
  const id = `p${useId().replace(/:/g, '')}`;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
      <svg
        width={markPx}
        height={markPx}
        viewBox="0 0 40 40"
        role="img"
        aria-label="Phil"
        style={{ flexShrink: 0 }}
      >
        <defs>
          <linearGradient id={`${id}-tower`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--ml-color-text-primary, #a8a29e)" />
            <stop offset="100%" stopColor="var(--ml-color-text-primary, #57534e)" />
          </linearGradient>
          <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--ml-color-text-primary, #9a5f2a)" />
            <stop offset="100%" stopColor="var(--ml-color-text-primary, #713f12)" />
          </linearGradient>
          <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="1" y2="0">
            <stop
              offset="0%"
              stopColor="var(--ml-color-text-primary, #fbbf24)"
              stopOpacity="0.55"
            />
            <stop
              offset="70%"
              stopColor="var(--ml-color-text-primary, #fde68a)"
              stopOpacity="0.2"
            />
            <stop offset="100%" stopColor="var(--ml-color-text-primary, #fffbeb)" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor="var(--ml-color-text-primary, #fef08a)"
              stopOpacity="0.95"
            />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.4" />
          </radialGradient>
        </defs>

        {/* Light beam (reads on dark or light) */}
        <path d="M 24.2 8.2 L 39.2 1.2 L 39.2 20.2 Z" fill={`url(#${id}-beam)`} />

        {/* Workshop base + paned window */}
        <rect
          x="9"
          y="30.5"
          width="22"
          height="6"
          rx="0.9"
          fill={`url(#${id}-wood)`}
          stroke="rgba(15, 23, 42, 0.22)"
          strokeWidth="0.5"
        />
        <rect x="16" y="31.4" width="8" height="3.2" rx="0.3" fill="rgba(0,0,0,0.2)" />
        <line
          x1="20"
          y1="31.4"
          x2="20"
          y2="34.6"
          stroke="rgba(250, 250, 250, 0.35)"
          strokeWidth="0.45"
        />
        <line
          x1="16"
          y1="33"
          x2="24"
          y2="33"
          stroke="rgba(250, 250, 250, 0.22)"
          strokeWidth="0.35"
        />

        {/* Tower */}
        <path
          d="M 14.8 30.4 L 16.4 12.2 L 23.6 12.2 L 25.2 30.4 Z"
          fill={`url(#${id}-tower)`}
          stroke="rgba(15, 23, 42, 0.18)"
          strokeWidth="0.45"
        />

        {/* Lantern + lit window */}
        <rect
          x="16.2"
          y="7.2"
          width="7.6"
          height="5.2"
          rx="0.6"
          fill="var(--ml-color-text-primary, #3f3a36)"
          stroke="rgba(15, 23, 42, 0.2)"
          strokeWidth="0.4"
        />
        <rect x="17" y="8.1" width="6" height="2.6" rx="0.2" fill={`url(#${id}-glow)`} />
        <rect
          x="19.6"
          y="6.1"
          width="0.8"
          height="1.2"
          fill="var(--ml-color-text-primary, #a8a29e)"
        />
        <path
          d="M 15.2 7.2 L 20 3.2 L 24.8 7.2"
          fill="none"
          stroke="var(--ml-color-text-primary, #44403c)"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />

        {/* Small workshop cue: gear at corner (minimal silhouette) */}
        <circle
          cx="5.2"
          cy="32.2"
          r="1.3"
          fill="none"
          stroke="var(--ml-color-text-primary, #a16207)"
          strokeWidth="0.55"
          opacity="0.9"
        />
        <circle
          cx="5.2"
          cy="32.2"
          r="0.4"
          fill="var(--ml-color-text-primary, #a16207)"
          opacity="0.85"
        />
        <line
          x1="5.2"
          y1="30.5"
          x2="5.2"
          y2="30.1"
          stroke="var(--ml-color-text-primary, #a16207)"
          strokeWidth="0.5"
        />
        <line
          x1="5.2"
          y1="33.9"
          x2="5.2"
          y2="34.3"
          stroke="var(--ml-color-text-primary, #a16207)"
          strokeWidth="0.5"
        />
        <line
          x1="3.5"
          y1="32.2"
          x2="3.1"
          y2="32.2"
          stroke="var(--ml-color-text-primary, #a16207)"
          strokeWidth="0.5"
        />
        <line
          x1="6.9"
          y1="32.2"
          x2="7.3"
          y2="32.2"
          stroke="var(--ml-color-text-primary, #a16207)"
          strokeWidth="0.5"
        />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
        <span
          style={{
            fontSize,
            fontWeight: 800,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-primary, #111827)',
          }}
        >
          Phil
        </span>
        <span
          style={{
            fontSize: size === 'sm' ? '0.52rem' : '0.58rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-accent-gold, #8b6c2f)',
          }}
        >
          Workspace assistant
        </span>
      </div>
    </div>
  );
}
