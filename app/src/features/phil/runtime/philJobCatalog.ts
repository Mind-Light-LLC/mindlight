/**
 * Client job catalog.
 *
 * The starter palette (`PHIL_JOB_STARTERS`) is GENERATED from the edge job
 * registry (single source of truth: `PHIL_JOB_REGISTRY` in
 * `supabase/functions/_shared/philPolicyEngine.ts`) via `npm run phil:manifest`
 * and re-exported here. Do not hand-maintain a parallel copy. The retired
 * `PHIL_V1_JOB_STARTERS` array lived here before this became registry-derived.
 *
 * `PHIL_JOB_PACK_OVERVIEW` below is a display-only grouping (not registry-derived)
 * and is still authored by hand.
 */
export { PHIL_JOB_STARTERS, type PhilJobStarter } from './philManifest.generated';

export type PhilJobPackOverview = {
  id: string;
  label: string;
  summary: string;
  jobs: string[];
};

export const PHIL_JOB_PACK_OVERVIEW: PhilJobPackOverview[] = [
  {
    id: 'money_in',
    label: 'Money In',
    summary: 'Launch campaigns and move grants from raw intent to an approved next action.',
    jobs: [
      'Campaign Launch',
      'Grant Pursuit Decision',
      'Grant Draft Builder',
      'Grant NOFO Eligibility',
      'Funder Brief',
      'Weekly Revenue Review',
    ],
  },
  {
    id: 'money_tracked',
    label: 'Money Tracked',
    summary:
      'Hold reconciliation, cash review, and coding workflows until the grants stack is stable.',
    jobs: ['Donation Reconciliation', 'Weekly Cash Snapshot', '990 Coding Draft'],
  },
  {
    id: 'impact_proven',
    label: 'Impact Proven',
    summary: 'Turn verified program and fundraising data into board-ready reporting.',
    jobs: ['Board Packet Builder', 'Funder Impact Report', 'Program Outcome Summary'],
  },
  {
    id: 'team_aligned',
    label: 'Team Aligned',
    summary: 'Route campaign, grant, and reporting drafts through the right approval path.',
    jobs: ['Approval Routing Check', 'Priority Action Plan', 'Weekly Ops Memo'],
  },
];
