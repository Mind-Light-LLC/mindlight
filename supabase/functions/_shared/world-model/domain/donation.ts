/**
 * Donation entity — financial contributions received by the organization.
 *
 * Unifies: crossPillarSnapshot donation rollups, phil-v2/tools/listRecentDonations,
 * and the `donations` table.
 */

import type { BaseEntity, EntityId, ISODateTime, MonetaryAmount } from './types.ts';

export type DonationStatus = 'completed' | 'pending' | 'failed' | 'refunded' | string;

export type DonationType = 'one_time' | 'recurring' | 'pledge' | string;

/**
 * Donation — a financial contribution to the organization.
 */
export type Donation = BaseEntity & {
  nonprofitId: EntityId;
  /** Program this donation supports (nullable — unrestricted if null). */
  programId: EntityId | null;
  /** Campaign this donation came through (nullable). */
  campaignId: EntityId | null;
  /** Donor name or reference (may be anonymized). */
  donorName: string | null;
  donorId: EntityId | null;
  amount: MonetaryAmount;
  currency: string;
  status: DonationStatus;
  type: DonationType;
  receivedAt: ISODateTime | null;
  /** Whether the donation is restricted to a specific use. */
  isRestricted: boolean;
  restrictionNote: string | null;
};

/** Summary projection for tool outputs. */
export type DonationSummary = Pick<
  Donation,
  'id' | 'donorName' | 'amount' | 'status' | 'receivedAt' | 'programId'
>;
