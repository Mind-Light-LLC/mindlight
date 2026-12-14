import type { FeatureFlagDefinition } from './registry';

/**
 * Phil chat thread flags (threads 1 to 9 of the Phil chat mockup), spread into
 * `WORKSPACE_DARK_FEATURE_FLAGS` so `darkFlags.ts` stays under the modularity soft target.
 * Mirrored in `supabase/functions/_shared/orgFeatureFlags/registry.ts` and named for Edge in
 * `supabase/functions/_shared/philOperatorFeatureFlag.ts`.
 *
 * Every flag defaults ON for all organizations (`ring_2`) while still honoring an explicit
 * `enabled = false` row in `org_feature_flags` as a per-org kill switch. Read them in the
 * browser with `useOrgFeatureFlag(key, nonprofitId)` and on Edge with `isOrgFeatureEnabled`.
 */
export const PHIL_REPLY_FOOTER_FLAG = 'phil.reply_footer' as const;
export const PHIL_ASK_FIRST_V2_FLAG = 'phil.ask_first_v2' as const;
export const PHIL_ACTION_RECEIPTS_FLAG = 'phil.action_receipts' as const;
export const PHIL_ACTIVITY_DIGEST_FLAG = 'phil.activity_digest' as const;
export const PHIL_TEAMMATE_ACTIVITY_FLAG = 'phil.teammate_activity' as const;
export const PHIL_REVIEW_CHECKS_FLAG = 'phil.review_checks' as const;
export const PHIL_WIDGET_CREATE_FLAG = 'phil.widget_create' as const;
export const PHIL_WORKSPACE_PREVIEW_FLAG = 'phil.workspace_preview' as const;
export const PHIL_HUMAN_ONLY_HANDOFF_FLAG = 'phil.human_only_handoff' as const;

export const PHIL_THREAD_FEATURE_FLAGS = [
  {
    key: PHIL_REPLY_FOOTER_FLAG,
    owner: 'phil-platform',
    description:
      'Shows source chips and a permission chip under each settled Phil reply (thread 1).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: false,
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_ASK_FIRST_V2_FLAG,
    owner: 'phil-platform',
    description:
      'Lets Phil ask up to six questions before acting, with a reason and a suggested answer for each (thread 2).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: false,
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_ACTION_RECEIPTS_FLAG,
    owner: 'phil-platform',
    description:
      'Commits an approved Phil write, returns its audit receipt, and offers a short undo window (thread 3).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'It writes to and reverses organization records, including event budgets and events people have signed up for.',
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_ACTIVITY_DIGEST_FLAG,
    owner: 'phil-platform',
    description:
      'Lets Phil answer what changed across the workspace with an activity digest (thread 4).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: "Digest rows show gifts, money and teammates' names.",
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_TEAMMATE_ACTIVITY_FLAG,
    owner: 'phil-platform',
    description: 'Lets Phil report what a named teammate has been working on (thread 5).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: "It shows one person's work history to another person on the team.",
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_REVIEW_CHECKS_FLAG,
    owner: 'phil-platform',
    description:
      "Lets Phil check a teammate's grant work against budget caps and compliance rules and show the checks card (thread 6).",
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'The checks read grant budgets and name whose work is under review.',
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_WIDGET_CREATE_FLAG,
    owner: 'phil-platform',
    description:
      'Lets an approved Phil widget proposal install the card on a workspace (thread 7).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'Installed cards can show grants, donor totals and funds to everyone who opens the workspace.',
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_WORKSPACE_PREVIEW_FLAG,
    owner: 'phil-platform',
    description:
      'Shows a full workspace preview in chat, and one approval creates the page and its cards (thread 8).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'The new page can hold client or personal data from a sheet and sets who on the team can see it.',
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
  {
    key: PHIL_HUMAN_ONLY_HANDOFF_FLAG,
    owner: 'phil-platform',
    description:
      'Lets Phil name who can do an act it never does itself, such as a refund, and hand it to them (thread 9).',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'It covers refunds and payments, names the people allowed to make them, and marks gifts as duplicates.',
    addedOn: '2026-12-09',
    removeBy: '2027-03-31',
  },
] as const satisfies readonly FeatureFlagDefinition[];
