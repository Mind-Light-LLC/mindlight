import React from 'react';
import { Link } from 'react-router';
import { tierGlanceLabel, TRUST_TOOLTIP_REGISTRY } from '@features/trust';
import styles from '../DiscoveryMap.module.css';
import type { DiscoveryNonprofit } from '../types';

export interface TrustGlanceChipsProps {
  nonprofit: Pick<DiscoveryNonprofit, 'trust_tier' | 'trust_ein_norm'>;
}

/**
 * Registry / IRS snapshot signal — distinct from partner “Verified”.
 */
export function TrustGlanceChips({ nonprofit }: TrustGlanceChipsProps) {
  const tier = nonprofit.trust_tier;
  const ein = nonprofit.trust_ein_norm;
  if (tier === undefined && !(ein && ein.length === 9)) return null;

  const verifyHref = ein && ein.length === 9 ? `/verify/${ein}` : null;

  return (
    <div className={styles.badges} style={{ marginTop: 6 }}>
      {tier !== undefined ? (
        <span
          className={styles.badge}
          title={TRUST_TOOLTIP_REGISTRY}
          style={{
            borderColor: 'rgba(56, 189, 248, 0.45)',
            background: 'rgba(56, 189, 248, 0.12)',
            color: '#0ea5e9',
          }}
        >
          {tierGlanceLabel(tier)}
        </span>
      ) : verifyHref ? (
        <span
          className={styles.badge}
          title={TRUST_TOOLTIP_REGISTRY}
          style={{
            borderColor: 'rgba(148, 163, 184, 0.45)',
            background: 'rgba(148, 163, 184, 0.12)',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Public records
        </span>
      ) : null}
      {verifyHref ? (
        <Link
          to={verifyHref}
          className={styles.hoverPreviewSecondary}
          style={{
            fontSize: 11,
            padding: '2px 8px',
            textDecoration: 'none',
            borderRadius: 6,
            border: '1px solid rgba(255,255,255,0.2)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          Details
        </Link>
      ) : null}
    </div>
  );
}
