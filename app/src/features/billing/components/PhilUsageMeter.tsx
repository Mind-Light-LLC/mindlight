import React, { useEffect, useMemo, useState } from 'react';
import { dashboardApi } from '@api';

import { formatTokenCount } from '../pendingMemberWorkspaceBilling/formatters';
import { METER, PENDING_AIRY } from '../pendingMemberWorkspaceBilling/palette';
import { UsageMeterBar } from '../pendingMemberWorkspaceBilling/UsageMeterBar';
import PhilUsageDetailModal from './PhilUsageDetailModal';
import { readPhilUsage } from '@lib/philUsage';
import type { WorkspaceBillingSummary } from '../billingUsageTypes';

type Props = {
  /** Resolved workspace org id. When null/empty the meter renders nothing. */
  nonprofitId: string | null;
};

/**
 * Read-only monthly Phil usage derived from the same workspace billing source
 * the billing page uses (`phil_monthly_token_cap` / `phil_monthly_tokens_used`).
 * Returns null when the org exposes no finite monthly token ceiling, so we never
 * fabricate a number for workspaces that lack the data.
 *
 * Moved to `@lib/philUsage` on 2026-09-04 when Phil's composer became a second
 * caller. It stayed private here while this was the only reader, but two copies
 * of "how much is left" is how two surfaces start disagreeing about it. The lib
 * version types its input structurally, so this file keeps its own
 * `WorkspaceBillingSummary` as the compile-time contract while the arithmetic
 * has exactly one definition.
 */

/**
 * Compact, persistent Phil usage strip for the workspace sidebar footer. One line
 * (label + token count) above a slim {@link UsageMeterBar}, styled to match the
 * existing Phil billing chrome. Read-only: it reuses the billing usage source and
 * renders nothing when usage data is unavailable for the workspace. Clicking the
 * strip (or pressing Enter / Space on it) opens {@link PhilUsageDetailModal} with
 * the in-depth by-skill / tools / recent-turns breakdown.
 */
export default function PhilUsageMeter({ nonprofitId }: Props) {
  const [summary, setSummary] = useState<WorkspaceBillingSummary | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setSummary(null);
      return undefined;
    }
    (async () => {
      const { data, error } = await dashboardApi.fetchWorkspaceBillingSummary(nonprofitId);
      if (cancelled) return;
      setSummary(data && !error ? (data as WorkspaceBillingSummary) : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const readout = useMemo(() => readPhilUsage(summary), [summary]);
  if (!readout || !nonprofitId) return null;

  const palette = PENDING_AIRY.phil;
  // NOTE: the modal is a SIBLING of the clickable strip (not a child) so its
  // portaled events (e.g. the backdrop-close click) never bubble through the
  // React tree into the strip's onClick and re-open it.
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-label="Phil usage this month — view details"
        onClick={() => setDetailOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setDetailOpen(true);
          }
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          flexShrink: 0,
          padding: '0.5rem 0.6rem',
          borderRadius: 12,
          background: hovered ? palette.hoverBg : palette.wrapBg,
          border: palette.border,
          fontFamily: '"Manrope", sans-serif',
          cursor: 'pointer',
          transition: 'background 0.15s ease, box-shadow 0.15s ease',
          boxShadow: hovered ? '0 2px 10px rgba(139, 92, 246, 0.16)' : 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '0.5rem',
          }}
        >
          <span
            style={{
              fontSize: '0.66rem',
              fontWeight: 700,
              letterSpacing: '0.02em',
              color: palette.labelColor,
            }}
          >
            Phil usage · this month
          </span>
          <span
            style={{
              fontSize: '0.64rem',
              fontWeight: 600,
              color: palette.summaryColor,
              whiteSpace: 'nowrap',
            }}
          >
            {formatTokenCount(readout.used)} / {formatTokenCount(readout.cap)} tokens
          </span>
        </div>
        <UsageMeterBar
          used={readout.used}
          cap={readout.cap}
          color={METER.phil}
          trackBackground={palette.meterTrack}
          height={7}
        />
      </div>
      <PhilUsageDetailModal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        nonprofitId={nonprofitId}
        readout={readout}
      />
    </>
  );
}
