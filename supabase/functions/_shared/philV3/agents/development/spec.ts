/**
 * Phil Development: the donors and fundraising sub-agent (Dishant, 2026-09-23).
 *
 * DATA ONLY. It names the tools Phil Development may use; the nested loop
 * receives only those names out of what the parent turn already holds, so this
 * file can narrow Phil Development but never widen it past the parent's autonomy
 * leash, its membership-verified org, a kill switch, or the per-turn connector
 * filter (a CRM read or write is offered only when that CRM is connected).
 *
 * Tools, and why each is here:
 *   reads       get_giving_summary (how much was raised: the one complete,
 *               server-computed total; the list reads are samples),
 *               list_recent_donations (who gave last: the thank-you that was
 *               mis-routed twice starts here), list_unthanked_gifts (the
 *               stewardship queue), list_top_donors, list_lapsed_donors,
 *               list_donor_call_list (who to ask this week and for how much),
 *               list_active_campaigns (what is already running, read before
 *               campaign-create), and one synced-records read per donor CRM.
 *               get_integration_status and list_active_programs are named so
 *               the agent can say a CRM is not connected and ground an appeal;
 *               both stay with the parent too (PARENT_RETAINED_CAPABILITIES).
 *   specialists donor_brief, stewardship_draft, appeal_draft (run(), never
 *               commit(); a draft is text, never saved or sent).
 *   actions     campaign-create and the donor CRM connector writes. Stage only.
 *   staged      none.
 *
 * NOT NAMED, and why:
 *   - list_stripe_records and list_mailchimp_records: payment and email-list
 *     reads that are not donor CRMs; "what came through Stripe" is a books
 *     question as often as a donor one, so the parent keeps both.
 *   - create_bill_in_quickbooks: an accounts-payable write, not fundraising.
 *   - campaignDraft and thank_you_letter: neither is offered as an in-turn tool
 *     (campaignDraft needs a campaign id from the page; thank_you_letter is a
 *     keyword-routed recipe). A spec can only name tools the parent turn built,
 *     so wrapping either is a change to agent/specialistTools.ts first.
 *   - list_recent_events and event-create: events are general workspace work.
 *
 * `DEVELOPMENT_BUDGET` and `DEVELOPMENT_DEADLINE_MS` are RATIONS sized to what a
 * nested loop costs today. No `any`, no em dashes.
 */

import type { SubAgentBudget, SubAgentSpec } from '../types.ts';
import { DEVELOPMENT_DESCRIPTION, DEVELOPMENT_IDENTITY, DEVELOPMENT_TASK_RULES } from './prompt.ts';

/** Donor and gift reads from Mind Light's own tables. */
export const DEVELOPMENT_DONOR_READS: readonly string[] = [
  'get_giving_summary',
  'list_recent_donations',
  'list_unthanked_gifts',
  'list_top_donors',
  'list_lapsed_donors',
  'list_donor_call_list',
  'list_active_campaigns',
];

/**
 * The synced-records read for every donor CRM the connector registry declares
 * (connectorReadCapabilities.ts: `list_<slug>_records`). A domain fact: these
 * providers are where a nonprofit keeps its constituents and gifts.
 */
export const DEVELOPMENT_CRM_READS: readonly string[] = [
  'list_bloomerang_records',
  'list_blackbaud_records',
  'list_donorperfect_records',
  'list_hubspot_records',
  'list_kindful_records',
  'list_littlegreenlight_records',
  'list_neoncrm_records',
  'list_salesforce_records',
];

/** General context the agent reads; the parent keeps these as well. */
export const DEVELOPMENT_CONTEXT_READS: readonly string[] = [
  'get_integration_status',
  'list_active_programs',
];

/** Stage-only writes: a fundraising campaign, and the donor CRM connector writes. */
export const DEVELOPMENT_ACTIONS: readonly string[] = [
  'campaign-create',
  'create_constituent_in_salesforce',
  'create_opportunity_in_salesforce',
  'create_constituent_in_bloomerang',
  'record_gift_in_bloomerang',
];

/**
 * Six reads: resolve the donor (one list), a second list to confirm or widen,
 * the specialist draft, and room for a connection check. One stage: a turn
 * creates one campaign or one CRM record, and the collector keeps one staged
 * action per turn.
 */
export const DEVELOPMENT_BUDGET: SubAgentBudget = { reads: 6, actions: 1 };

/** Two sequential specialist calls plus reads fit well inside the shared 40 s cap. */
export const DEVELOPMENT_DEADLINE_MS = 35_000;

export const spec: SubAgentSpec = {
  id: 'development',
  label: 'Phil Development',
  toolName: 'delegate_to_development',
  description: DEVELOPMENT_DESCRIPTION,
  identity: DEVELOPMENT_IDENTITY,
  taskRules: DEVELOPMENT_TASK_RULES,
  readCapabilities: [
    ...DEVELOPMENT_DONOR_READS,
    ...DEVELOPMENT_CRM_READS,
    ...DEVELOPMENT_CONTEXT_READS,
  ],
  specialistSkills: ['donor_brief', 'stewardship_draft', 'appeal_draft'],
  stagedSkills: [],
  actionCapabilities: [...DEVELOPMENT_ACTIONS],
  tier: 'balanced',
  budget: { ...DEVELOPMENT_BUDGET },
  deadlineMs: DEVELOPMENT_DEADLINE_MS,
  // Every answer names a real donor or gift: no read, no answer. This is also
  // what stops a note drafted to a donor nobody looked up from reaching Phil.
  requiresToolEvidence: true,
};
