import React from 'react';

import { Badge } from '@components/ui';
import type { BadgeProps } from '@components/ui';

import type {
  MissionLedgerAttribution,
  MissionLedgerSource,
} from '../fixtures/missionLedgerFixture';

/**
 * Maps a `MissionLedgerSource` to a label + Badge variant. Centralized
 * so the four section components share the same colors and copy. The
 * choice of variant follows the convention used in the existing
 * dashboard chrome:
 *
 *   - IRS 990     → info (blue) — public-record official document
 *   - Candid      → purple — structured partner data
 *   - Website     → gold — org-volunteered, lower trust without review
 *   - Phil draft  → outline — unsourced bootstrap heuristic
 *   - Admin edit  → success (green) — already vetted by a human
 *   - Volunteer   → neutral — historical edit, no special treatment
 *
 * Color choices are reviewed by Design in the handoff doc — see the
 * Wave 2 question log appended to this file.
 */
interface SourceMeta {
  label: string;
  variant: BadgeProps['variant'];
}

const SOURCE_META: Record<MissionLedgerSource, SourceMeta> = {
  imported_irs_990: { label: 'IRS 990', variant: 'info' },
  imported_candid: { label: 'Candid', variant: 'purple' },
  imported_website: { label: 'Website', variant: 'gold' },
  phil_bootstrap: { label: 'Phil draft', variant: 'outline' },
  admin_edit: { label: 'Admin edit', variant: 'success' },
  volunteer_edit: { label: 'Volunteer edit', variant: 'neutral' },
};

export interface SourceAttributionBadgeProps {
  attribution: MissionLedgerAttribution;
  /**
   * `compact` drops the author label suffix (used inside tight row
   * headers); `expanded` shows author + freshness as plain text next
   * to the pill.
   */
  layout?: 'compact' | 'expanded';
  className?: string;
}

function formatFreshness(iso: string): string {
  // Avoid Intl variability in test runs by formatting the ISO date
  // explicitly. Sprint 1.4 swaps this for the project-wide
  // `formatRelativeTime` helper when the UI ships with proper i18n.
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  } catch {
    return iso;
  }
}

export function SourceAttributionBadge({
  attribution,
  layout = 'compact',
  className,
}: SourceAttributionBadgeProps) {
  const meta = SOURCE_META[attribution.source];
  const author = attribution.authorLabel;
  const dateLabel = formatFreshness(attribution.updatedAt);

  return (
    <span
      className={className}
      data-testid={`source-attribution-${attribution.source}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.4rem',
        fontSize: '0.72rem',
        color: 'rgba(225, 220, 205, 0.7)',
      }}
    >
      <Badge variant={meta.variant} size="xs" aria-label={`Source: ${meta.label}`}>
        {meta.label}
      </Badge>
      {layout === 'expanded' ? (
        <span style={{ letterSpacing: '0.02em' }}>
          {author ? `${author} · ` : ''}
          {dateLabel}
        </span>
      ) : null}
    </span>
  );
}
