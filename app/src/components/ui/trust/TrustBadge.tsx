import React from 'react';
import {
  AlertCircle,
  Award,
  BadgeCheck,
  FileText,
  GitCompareArrows,
  type LucideIcon,
} from 'lucide-react';
import type { SourceAttribution, VerificationLevel } from '@/types/provenance';

/**
 * Verification ladder trust badge.
 *
 * Renders an L0..L4 verification level (from the provenance contract at
 * `@/types/provenance`) with an accessible label, a per-level visual treatment
 * that never relies on color alone, and a short tooltip explaining what the
 * level means.
 *
 * Presentational only: no data fetching, no writes, no PII. It renders whatever
 * level it is handed and only fail-safes to L0 when none is present (see
 * `resolveLevel`). Level derivation lives in the Wave 0 contract
 * (`deriveVerificationLevel`), not here.
 *
 * Honest framing is the point: L0 reads as visibly weakest (dashed outline,
 * muted neutral) and L4 reads as strongest (gold). The level code text
 * (`L0`..`L4`) plus a distinct glyph guarantee the treatment is legible without
 * color, satisfying WCAG use-of-color guidance.
 *
 * Structurally mirrors `src/components/ui/Badge.tsx` (inline
 * `React.CSSProperties`, a `lucide-react` icon, pill shape, `role="status"`)
 * but is a distinct component: it adds the non-color-only level glyph, an
 * ordinal level semantic, and a self-contained tooltip that `Badge` lacks.
 *
 * ```tsx
 * <TrustBadge level="L3" />
 * <TrustBadge attribution={attr} size="sm" />
 * <TrustBadge level="L0" showLabel={false} />
 * ```
 */

export type TrustBadgeSize = 'xs' | 'sm' | 'md';

export interface TrustBadgeProps {
  /**
   * Verification level to render. Takes precedence over `attribution`. When
   * omitted, the level is read from `attribution.verification_level`, then
   * falls back to L0 (the fail-safe).
   */
  level?: VerificationLevel;
  /**
   * Full attribution; the level is read from its `verification_level`. The
   * badge does NOT derive the level itself (that is contract work). A legacy
   * row with an undefined `verification_level` falls through to L0.
   */
  attribution?: SourceAttribution;
  /** Visual scale. Mirrors the `Badge` size scale. Defaults to `sm`. */
  size?: TrustBadgeSize;
  /** When false, render the glyph and level code only (no word label). Default true. */
  showLabel?: boolean;
  /** Optional extra class on the root for layout (margins, etc.). */
  className?: string;
}

/** Per-level visual + copy descriptor. Color is a secondary signal only. */
interface LevelDescriptor {
  /** Distinct glyph; carries the non-color signal alongside the level code. */
  icon: LucideIcon;
  /** Short word label, e.g. "Third-party". */
  label: string;
  /** One sentence explaining the level, surfaced in the tooltip. No em dashes. */
  description: string;
  background: string;
  color: string;
  border: string;
  /** Dashed outline marks the unverified floor (L0) as visibly weakest. */
  dashed: boolean;
}

/**
 * L0..L4 treatment table. Each level pairs a distinct glyph and level code with
 * a muted-to-strong color ramp. L0 is dashed, outline-only, and lowest weight;
 * L4 is the gold high-water mark. Color ramps reuse `Badge` palette tokens.
 */
const LEVELS: Record<VerificationLevel, LevelDescriptor> = {
  L0: {
    icon: AlertCircle,
    label: 'Self-attested',
    description:
      'Self-attested by the organization with no supporting evidence. Treat as unverified.',
    background: 'transparent',
    color: 'rgba(255,255,255,0.62)',
    border: '1px dashed rgba(255,255,255,0.32)',
    dashed: true,
  },
  L1: {
    icon: FileText,
    label: 'Document-backed',
    description: 'Backed by a verbatim span from a source document, such as a website or filing.',
    background: 'rgba(59,130,246,0.12)',
    color: '#93C5FD',
    border: '1px solid rgba(59,130,246,0.3)',
    dashed: false,
  },
  L2: {
    icon: GitCompareArrows,
    label: 'Cross-source',
    description: 'Corroborated across two or more independent sources.',
    background: 'rgba(139,92,246,0.14)',
    color: '#C4B5FD',
    border: '1px solid rgba(139,92,246,0.3)',
    dashed: false,
  },
  L3: {
    icon: BadgeCheck,
    label: 'Third-party',
    description:
      'Verified by a third-party record, such as an IRS 990, Candid, or controlled-capture media.',
    background: 'rgba(34,197,94,0.12)',
    color: '#86EFAC',
    border: '1px solid rgba(34,197,94,0.3)',
    dashed: false,
  },
  L4: {
    icon: Award,
    label: 'Independently evaluated',
    description: 'Assessed by an independent external evaluator.',
    background: 'rgba(212,175,55,0.14)',
    color: '#F4D050',
    border: '1px solid rgba(212,175,55,0.34)',
    dashed: false,
  },
};

const SIZES: Record<
  TrustBadgeSize,
  { paddingY: string; paddingX: string; fontSize: string; iconSize: number }
> = {
  xs: { paddingY: '2px', paddingX: '6px', fontSize: '0.65rem', iconSize: 11 },
  sm: { paddingY: '3px', paddingX: '8px', fontSize: '0.72rem', iconSize: 13 },
  md: { paddingY: '4px', paddingX: '10px', fontSize: '0.8rem', iconSize: 15 },
};

const VALID_LEVELS: readonly VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];

/** Defensive: true only for an in-range ladder level arriving from any boundary. */
function isVerificationLevel(value: unknown): value is VerificationLevel {
  return typeof value === 'string' && (VALID_LEVELS as readonly string[]).includes(value);
}

/**
 * Resolve the level to render: explicit `level`, then
 * `attribution.verification_level`, then the L0 fail-safe. Any value outside
 * L0..L4 (through an untyped boundary) is treated as L0. Never throws, never
 * renders blank.
 */
export function resolveLevel(
  level: VerificationLevel | undefined,
  attribution: SourceAttribution | undefined,
): VerificationLevel {
  const candidate = level ?? attribution?.verification_level;
  return isVerificationLevel(candidate) ? candidate : 'L0';
}

let tooltipIdCounter = 0;

export const TrustBadge: React.FC<TrustBadgeProps> = ({
  level,
  attribution,
  size = 'sm',
  showLabel = true,
  className,
}) => {
  const resolved = resolveLevel(level, attribution);
  const descriptor = LEVELS[resolved];
  const sizes = SIZES[size];
  const Icon = descriptor.icon;

  // Stable per-instance id for the aria-describedby tooltip region.
  const tooltipId = React.useMemo(() => {
    tooltipIdCounter += 1;
    return `trust-badge-desc-${tooltipIdCounter}`;
  }, []);

  const accessibleLabel = `Verification level ${resolved}, ${descriptor.label}`;

  const rootStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: `${sizes.paddingY} ${sizes.paddingX}`,
    background: descriptor.background,
    color: descriptor.color,
    border: descriptor.border,
    borderRadius: '999px',
    fontSize: sizes.fontSize,
    // L0 sits at the lowest visual weight; verified rungs read heavier.
    fontWeight: descriptor.dashed ? 600 : 700,
    letterSpacing: '0.02em',
    lineHeight: 1.25,
    whiteSpace: 'nowrap',
  };

  // Visually hidden description region; referenced by aria-describedby so screen
  // readers reach it. Native `title` provides the sighted hover affordance.
  const srOnlyStyle: React.CSSProperties = {
    position: 'absolute',
    width: '1px',
    height: '1px',
    padding: 0,
    margin: '-1px',
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
    border: 0,
  };

  return (
    <span
      className={className}
      style={rootStyle}
      role="status"
      aria-label={accessibleLabel}
      aria-describedby={tooltipId}
      title={descriptor.description}
      data-level={resolved}
    >
      <Icon size={sizes.iconSize} aria-hidden="true" />
      <span aria-hidden="true" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {resolved}
      </span>
      {showLabel && <span aria-hidden="true">{descriptor.label}</span>}
      <span id={tooltipId} style={srOnlyStyle}>
        {descriptor.description}
      </span>
    </span>
  );
};
