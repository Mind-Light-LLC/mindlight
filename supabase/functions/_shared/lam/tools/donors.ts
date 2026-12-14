/**
 * Phil tool declarations: Donors. One `PhilToolDecl` per tool; see `types.ts`.
 *
 * The edit tools (PHIL-EDIT-DONORS, 2026-11-25) live in `donors/`: gifts,
 * households, members and soft credits in `giftHouseholdTools.ts`; pledges,
 * automation rules, interactions and follow-ups in `pledgeStewardshipTools.ts`.
 * Each stages for approval and runs on the client after the person approves.
 *
 * Five of the thirteen stay dark (`offered: false`) because they mutate gifts,
 * installments received, or soft credits: `update_donor_gift`,
 * `cancel_donor_pledge`, `record_pledge_installment`, `add_soft_credit` and
 * `update_soft_credit`. `create_donor_pledge` is offered as a stage-only
 * promise-to-give record (no charge or payment rail), alongside the five
 * non-money donor tools reviewed in `philv3-action-tools-stage-only.test.ts`.
 * No `any`, no em dashes.
 */

import { card, type PhilToolDecl } from './types.ts';
import { GIFT_HOUSEHOLD_TOOLS } from './donors/giftHouseholdTools.ts';
import { PLEDGE_STEWARDSHIP_TOOLS } from './donors/pledgeStewardshipTools.ts';

// prettier-ignore
export const DONOR_TOOLS: readonly PhilToolDecl[] = [
  { name: 'donor-add', card: card('Add Donor Record', 'donors', 'donors', 'form'), pillars: ['donors'] },
  { name: 'prepare_giving_link', card: card('Prepare Giving Link', 'donors', 'donors', 'form'), pillars: ['donors'] },
  { name: 'draft_stewardship_message', card: card('Draft Donor Thank-You', 'donors', 'donors', 'draft'), pillars: ['donors'] },
  { name: 'draft_appeal', card: card('Draft Fundraising Appeal', 'donors', 'donors', 'draft'), pillars: ['donors'] },
  ...GIFT_HOUSEHOLD_TOOLS,
  ...PLEDGE_STEWARDSHIP_TOOLS,
];
