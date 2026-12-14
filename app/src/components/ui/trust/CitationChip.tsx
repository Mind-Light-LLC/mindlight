import React from 'react';
import { ExternalLink, FileX } from 'lucide-react';
import type { SourceAttribution } from '@/types/provenance';

/**
 * Citation chip: a click target that asks the caller to open the source behind
 * a claim. It never fetches, resolves, or renders the source document itself.
 * It emits `onViewSource(sourceRef)` on click and on keyboard activation; the
 * caller owns what "view" means.
 *
 * Presentational only: no data fetching, no writes, no PII (it shows a source
 * reference and an optional human label, not donor data).
 *
 * Accessibility: a native `<button>` gives click plus Enter and Space parity
 * and a focusable, labelled control for free. A long `sourceRef` is truncated
 * with an ellipsis in the visible label but kept reachable via the `title`
 * attribute, so the layout never overflows and the full value stays available.
 * An empty or missing `sourceRef` renders a disabled, non-interactive "No
 * source" chip rather than an empty click target. The interactive chip meets a
 * 44x44 px minimum touch target.
 *
 * ```tsx
 * <CitationChip sourceRef="https://example.org/990" onViewSource={open} />
 * <CitationChip sourceRef={ref} label="IRS Form 990 (2023)" onViewSource={open} />
 * ```
 */

export interface CitationChipProps {
  /** Source reference to display and pass back on activation (e.g. `source_ref`). */
  sourceRef: string;
  /** Human label; falls back to a truncated `sourceRef` when omitted. */
  label?: string;
  /** Optional attribution for richer context; not required to render. */
  attribution?: SourceAttribution;
  /** Caller opens the source. The chip never fetches. */
  onViewSource: (ref: string) => void;
  /** Render a non-interactive, `aria-disabled` chip that fires no callback. */
  disabled?: boolean;
  /** Optional extra class on the root for layout. */
  className?: string;
}

/**
 * True when the user asks for reduced motion. Local to this folder (no shared
 * hook exists and adding one is out of scope for this slug). SSR-safe: returns
 * false when `matchMedia` is unavailable.
 */
function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const getInitial = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;

  const [reduced, setReduced] = React.useState<boolean>(getInitial);

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/** Max visible characters before the label is ellipsized. */
const MAX_LABEL_CHARS = 42;

/** Truncate a long ref for display while keeping the full value in `title`. */
function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  // Keep the leading context; a trailing ellipsis signals more is available.
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export const CitationChip: React.FC<CitationChipProps> = ({
  sourceRef,
  label,
  attribution,
  onViewSource,
  disabled = false,
  className,
}) => {
  const trimmedRef = sourceRef.trim();
  const hasSource = trimmedRef.length > 0;
  // No usable ref is a hard-disabled state regardless of the `disabled` prop.
  const isDisabled = disabled || !hasSource;

  // `attribution.evidence` is secondary context only, never an interactive
  // element. It enriches the hover title when present.
  const evidence = attribution?.evidence?.trim();

  const visibleLabel = hasSource ? (label ?? truncate(trimmedRef, MAX_LABEL_CHARS)) : 'No source';

  // Full value stays reachable on hover even when the visible label is short.
  // Evidence, when present, is appended as secondary context after a colon.
  const titleText = hasSource
    ? evidence
      ? `${trimmedRef}: ${evidence}`
      : trimmedRef
    : 'No source available for this claim';

  const accessibleLabel = hasSource ? `View source: ${label ?? trimmedRef}` : 'No source available';

  const [isFocus, setIsFocus] = React.useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();

  const rootStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    minHeight: '44px',
    minWidth: '44px',
    padding: '6px 12px',
    maxWidth: '100%',
    background: isDisabled ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)',
    color: isDisabled ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.82)',
    border: isDisabled ? '1px dashed rgba(255,255,255,0.18)' : '1px solid rgba(255,255,255,0.16)',
    borderRadius: '999px',
    fontSize: '0.72rem',
    fontWeight: 600,
    letterSpacing: '0.02em',
    lineHeight: 1.25,
    cursor: isDisabled ? 'not-allowed' : 'pointer',
    // Respect reduced motion: suppress the transition entirely when the user
    // asks for reduced motion, otherwise a short color/shadow fade (no
    // transform-based motion either way).
    transition: prefersReducedMotion
      ? 'none'
      : 'background 120ms ease, color 120ms ease, box-shadow 120ms ease',
    boxShadow: isFocus && !isDisabled ? '0 0 0 3px rgba(212,175,55,0.35)' : 'none',
    outline: 'none',
    textAlign: 'left',
  };

  const labelStyle: React.CSSProperties = {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    minWidth: 0,
  };

  const handleClick = () => {
    if (isDisabled) return;
    onViewSource(trimmedRef);
  };

  const Icon = hasSource ? ExternalLink : FileX;

  return (
    <button
      type="button"
      className={className}
      style={rootStyle}
      onClick={handleClick}
      onFocus={() => setIsFocus(true)}
      onBlur={() => setIsFocus(false)}
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      aria-label={accessibleLabel}
      title={titleText}
      data-has-source={hasSource}
    >
      <Icon size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span style={labelStyle}>{visibleLabel}</span>
    </button>
  );
};
