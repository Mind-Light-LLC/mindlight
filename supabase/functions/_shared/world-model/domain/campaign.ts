/**
 * Campaign entity — fundraising or awareness campaigns run by an organization.
 *
 * Unifies: buildOrgContextPack campaigns, public-org-context campaigns,
 * crossPillarSnapshot campaign linkage, and the `campaigns` /
 * `fundraising_campaigns` tables.
 */

import type { BaseEntity, EntityId, MonetaryAmount } from './types.ts';

export type CampaignStatus = 'active' | 'paused' | 'completed' | 'draft' | string;

/**
 * Campaign — a fundraising or awareness drive linked to the organization
 * and optionally to a specific program.
 */
export type Campaign = BaseEntity & {
  nonprofitId: EntityId;
  /** The program this campaign supports (nullable). */
  programId: EntityId | null;
  name: string;
  description: string | null;
  status: CampaignStatus;
  goal: MonetaryAmount | null;
  raised: MonetaryAmount | null;
  startDate: string | null;
  endDate: string | null;
};

/** Minimal projection for context packs. */
export type CampaignSummary = Pick<Campaign, 'id' | 'name' | 'status'>;

/** Public projection for Discovery Map (anonymous-safe). */
export type CampaignPublicSummary = Pick<Campaign, 'name' | 'goal' | 'raised'>;
