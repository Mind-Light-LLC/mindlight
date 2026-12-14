/**
 * Grant Fit Band Selectors and Types
 *
 * Deterministic fit band badge selectors and types used by GrantCard
 * (`STRONG / MODERATE / EXPLORE / REVIEW`).
 */

import type { GrantFitBand, GrantFitReason, GrantFitWarning } from '../components/grant-card/types';

export type { GrantFitBand, GrantFitReason, GrantFitWarning };

export type GrantFitResult = {
  grantId: string;
  total: number;
  band: GrantFitBand;
  hasDealbreaker: boolean;
  subscores: Record<string, number>;
  reasons: GrantFitReason[];
  warnings: GrantFitWarning[];
};

/**
 * Tier-1 selectors used by the GrantCard badge UI.
 * Derived deterministically so the badge is consistent across surfaces.
 */
export function bandLabel(band: GrantFitBand): string {
  switch (band) {
    case 'strong':
      return 'STRONG FIT';
    case 'moderate':
      return 'MODERATE';
    case 'blocked':
      return 'REVIEW';
    default:
      return 'EXPLORE';
  }
}

export function bandColors(band: GrantFitBand): {
  bg: string;
  border: string;
  text: string;
} {
  switch (band) {
    case 'strong':
      return {
        bg: 'rgba(34, 197, 94, 0.12)',
        border: 'rgba(34, 197, 94, 0.35)',
        text: '#15803d',
      };
    case 'moderate':
      return {
        bg: 'rgba(212, 175, 55, 0.12)',
        border: 'rgba(212, 175, 55, 0.35)',
        text: '#b45309',
      };
    case 'blocked':
      return {
        bg: 'rgba(220, 38, 38, 0.10)',
        border: 'rgba(220, 38, 38, 0.32)',
        text: '#b91c1c',
      };
    default:
      return {
        bg: 'rgba(107, 114, 128, 0.12)',
        border: 'rgba(107, 114, 128, 0.3)',
        text: '#4b5563',
      };
  }
}
