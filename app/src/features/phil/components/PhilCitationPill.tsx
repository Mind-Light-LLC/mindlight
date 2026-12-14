import React from 'react';
import { safeExternalHref } from '@lib/url/safeExternalHref';

import styles from './PhilCitationPill.module.css';

/**
 * PhilCitationPill — Sprint 1.3 evidence surface.
 *
 * One inline pill per citation that Phil pulled from
 * `phil_knowledge_chunks`. A quiet bordered pill (Phil window mockup,
 * 2026-11-13) with a dot in its workspace area's colour (`tone`), else
 * keyed off `sourceClass`, that navigates to the source row on click.
 *
 * Contract: `docs/engineering/PHIL_EVIDENCE_CONTRACT.md §4` is the
 * source of truth for the citation shape and the color taxonomy. The
 * source-class taxonomy mirrors `PhilSourceClass` from the edge tree —
 * we inline it here to honor the monorepo boundary in `AGENTS.md`
 * (the dashboard never imports from `supabase/functions/_shared/`).
 *
 * Click behavior:
 *   - If `onActivate` is supplied, it fires (preferred for the
 *     Streaming Message bubble, which wires in the "Inspect this
 *     answer" drawer in Sprint 3.3). Ledger citations wired this way
 *     land on the Home trail (`citationNavigation` maps ledger → home).
 *   - Else, if `url` is present and routable, it opens via
 *     `window.location` for same-tab navigation; external URLs the
 *     indexer surfaces are opened in a new tab. Mission Ledger deep
 *     links (`/mission-ledger/...`) have no app route yet, so those
 *     pills render non-interactive with their source label instead of
 *     navigating to a 404.
 *   - Else the pill is disabled (rendered but non-interactive).
 */

export type PhilCitationPillSourceClass =
  'official' | 'verified_internal' | 'grant_history' | 'structured_public' | 'grounded_fallback';

export interface PhilCitationPillProps {
  /** Citation identifier, stable for the lifetime of a Phil turn. */
  citationId: string;
  /** Short human label (e.g. "IRS 990 (2024)" or "Mission Ledger"). */
  label: string;
  /** Optional URL to the underlying source. */
  url?: string | null;
  /** Source-class hint — drives the color band and a11y label. */
  sourceClass?: PhilCitationPillSourceClass | null;
  /** ISO 8601 timestamp of the source row's `updated_at`; rendered as a year hint. */
  freshness?: string | null;
  /** Optional click handler (defaults to navigating to `url`). */
  onActivate?: (citationId: string) => void;
  /** The workspace area's colour for the dot; a weak match keeps its amber dot. */
  tone?: string | null;
  /** Optional `data-testid` override (defaults to `phil-citation-pill`). */
  'data-testid'?: string;
}

const DOT_CLASS_BY_SOURCE: Record<PhilCitationPillSourceClass, string> = {
  verified_internal: styles.dotVerifiedInternal,
  official: styles.dotOfficial,
  grant_history: styles.dotGrantHistory,
  structured_public: styles.dotStructuredPublic,
  grounded_fallback: styles.dotGroundedFallback,
};

const SOURCE_LABEL: Record<PhilCitationPillSourceClass, string> = {
  verified_internal: 'Verified internal source',
  official: 'Official record',
  grant_history: 'Grant history',
  structured_public: 'Public source',
  grounded_fallback: 'Weak match, review it',
};

export function PhilCitationPill({
  citationId,
  label,
  url,
  sourceClass,
  freshness,
  onActivate,
  tone = null,
  'data-testid': testId = 'phil-citation-pill',
}: PhilCitationPillProps) {
  const cls = sourceClass ?? 'verified_internal';
  const dotClass = DOT_CLASS_BY_SOURCE[cls];
  const dotTone = cls === 'grounded_fallback' ? null : tone;
  const sourceLabel = SOURCE_LABEL[cls];
  const disabled = !onActivate && !isNavigableUrl(url);

  const handleClick = React.useCallback(() => {
    if (onActivate) {
      onActivate(citationId);
      return;
    }
    if (!isNavigableUrl(url)) return;
    const external = safeExternalHref(url);
    if (external) {
      window.open(external, '_blank', 'noopener,noreferrer');
      return;
    }
    // Routable internal deep link — same-tab navigation.
    window.location.href = url;
  }, [citationId, onActivate, url]);

  const yearHint = formatYearHint(freshness);
  const ariaLabel = buildAriaLabel(label, sourceLabel, yearHint);

  return (
    <span className={styles.pillWrap} data-testid={testId}>
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled}
        className={styles.pill}
        data-citation-id={citationId}
        data-source-class={cls}
        aria-label={ariaLabel}
        title={ariaLabel}
      >
        <span
          className={`${styles.dot} ${dotClass}`}
          style={dotTone ? { background: dotTone } : undefined}
          data-tone={dotTone ?? undefined}
          aria-hidden="true"
        />
        <span className={styles.label}>{label}</span>
        {yearHint ? <span className={styles.freshness}>{yearHint}</span> : null}
      </button>
    </span>
  );
}

/** The source line under an answer: a quiet "From", then the pills. */
export function PhilCitationRow({
  children,
  style,
  'data-testid': testId,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  'data-testid'?: string;
}) {
  return (
    <div
      className={styles.row}
      style={style}
      data-testid={testId}
      role="group"
      aria-label="Sources"
    >
      <span className={styles.from} aria-hidden="true">
        From
      </span>
      {children}
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * A root-relative app path ("/dashboard/..."). Not "//host" or "/\host", which
 * a browser reads as another origin, and no tab or line break, which a browser
 * deletes before it reads either. Anything with a scheme is external and is
 * opened only through safeExternalHref, so a javascript: citation opens nothing.
 */
function isInternalPath(value: string): boolean {
  return /^\/(?![/\\])/.test(value) && !/[\t\n\r]/.test(value);
}

/**
 * Mission Ledger deep links (`/mission-ledger/...`) have no app route yet —
 * ledger reads surface on the Home trail instead (`citationNavigation` maps
 * `ledger` → `home` for pills wired with `onActivate`). A bare-URL ledger pill
 * renders non-interactive with its source label rather than 404ing; drop this
 * guard when the ledger route ships.
 */
function isNavigableUrl(value: string | null | undefined): value is string {
  if (!value || value.startsWith('/mission-ledger')) return false;
  return safeExternalHref(value) !== undefined || isInternalPath(value);
}

/**
 * Render the freshness as a short year hint ("· 2024"). Dashes intentionally
 * avoided per `feedback_communication_style` — using middle-dot separator.
 */
function formatYearHint(freshness: string | null | undefined): string {
  if (!freshness) return '';
  const date = new Date(freshness);
  if (Number.isNaN(date.getTime())) return '';
  return `· ${date.getUTCFullYear()}`;
}

function buildAriaLabel(label: string, sourceLabel: string, yearHint: string): string {
  const parts = [sourceLabel, label];
  if (yearHint) parts.push(yearHint.replace('· ', ''));
  return parts.join(' · ');
}
