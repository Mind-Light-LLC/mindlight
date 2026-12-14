import type { DiscoveryNonprofit } from '../types';
import { isGlobalViewingOnly } from './discoveryViewingOnly';

/**
 * Giving signal helpers for the Discovery Map. The projection's metadata is
 * server-computed by the same gate as the donation Edge paths, so the map
 * never claims an org can take a gift unless the server would let it.
 */

/**
 * True when the org's coin can take a real donation right now. Global
 * viewing-only partners never light up: "Viewing only" and "Gives in
 * seconds" cannot honestly sit on the same card, whatever the data says.
 */
export function acceptsLiveDonations(nonprofit: DiscoveryNonprofit): boolean {
  if (isGlobalViewingOnly(nonprofit)) return false;
  return nonprofit.accepts_donations === true;
}

/**
 * Donor-recognizable labels for the projection's giving_methods keys.
 * 'link' is intentionally unlabeled (a checkout accelerant, not a rail donors
 * scan for); unknown keys are dropped rather than guessed.
 */
const GIVING_METHOD_LABELS: Record<string, string> = {
  card: 'Card',
  wallet: 'Apple / Google Pay',
  bank: 'Bank transfer',
  cashapp: 'Cash App',
};

export function getGivingMethodLabels(nonprofit: DiscoveryNonprofit): string[] {
  if (!acceptsLiveDonations(nonprofit)) return [];
  const methods = Array.isArray(nonprofit.giving_methods) ? nonprofit.giving_methods : [];
  return methods
    .map((m) => GIVING_METHOD_LABELS[m])
    .filter((label): label is string => Boolean(label));
}
