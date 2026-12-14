/**
 * Maps Multi-Stakeholder Data Orchestration principals (`StakeholderPrincipalKind`
 * + `StakeholderRoleTier`) onto `PhilStakeholderRole`, tailored `PhilPillBar`
 * placeholders (<= 80 chars), and grounded starter prompts.
 *
 * Pure module: zero I/O, zero `any`, zero em dashes.
 */

import {
  STAKEHOLDER_PRINCIPAL_KINDS,
  type StakeholderPrincipalKind,
  type StakeholderRoleTier,
} from '@api';
import type { PhilStakeholderRole } from '../contracts/philDataStandard';

export interface StakeholderPhilPromptStarter {
  readonly id: string;
  readonly label: string;
  readonly prompt: string;
  readonly cardKey?: string;
}

export interface StakeholderPhilCopyEntry {
  readonly principalKind: StakeholderPrincipalKind;
  readonly defaultPhilRole: PhilStakeholderRole;
  readonly badgeLabel: string;
  /** Kept <= 80 characters so `pillBarPlaceholder` never truncates or falls back. */
  readonly pillBarPlaceholder: string;
  readonly starterPrompts: readonly StakeholderPhilPromptStarter[];
}

const LEADERSHIP_TIERS: ReadonlySet<string> = new Set(['owner', 'admin', 'approver']);
const STAFF_OR_MEMBER_TIERS: ReadonlySet<string> = new Set(['member', 'observer']);

export const STAKEHOLDER_PHIL_COPY: Readonly<
  Record<StakeholderPrincipalKind, StakeholderPhilCopyEntry>
> = {
  nonprofit: {
    principalKind: 'nonprofit',
    defaultPhilRole: 'ed_admin',
    badgeLabel: 'Nonprofit Record',
    pillBarPlaceholder: 'Ask Phil about grants, restricted funds, or staged approvals',
    starterPrompts: [
      {
        id: 'np-grant-deadlines',
        label: 'Upcoming grant obligations',
        prompt: 'Which grant reports and compliance obligations are due next with citations?',
        cardKey: 'grants_pipeline',
      },
      {
        id: 'np-restricted-cash',
        label: 'Restricted vs unrestricted cash',
        prompt: 'Summarize restricted vs unrestricted fund balances from our verified ledger.',
        cardKey: 'restricted_funds',
      },
      {
        id: 'np-staged-approvals',
        label: 'Needs human approval',
        prompt: 'What staged actions are waiting for a named approver right now?',
        cardKey: 'needs_you',
      },
    ],
  },
  board: {
    principalKind: 'board',
    defaultPhilRole: 'board_read',
    badgeLabel: 'Board Fiduciary',
    pillBarPlaceholder: 'Ask Phil about cash runway, restricted funds, or board packets',
    starterPrompts: [
      {
        id: 'board-runway',
        label: 'Cash runway and reserves',
        prompt: 'Show operating cash runway and ASC 958 restricted fund coverage with citations.',
        cardKey: 'board_fiduciary_pulse',
      },
      {
        id: 'board-filings',
        label: 'CA AB 488 and IRS 990 status',
        prompt: 'Are all federal 990 and California AB 488 obligations current on the record?',
        cardKey: 'board_compliance_watch',
      },
      {
        id: 'board-packet-summary',
        label: 'Prepare board packet brief',
        prompt: 'Draft a cited executive summary of key changes since the last board packet.',
        cardKey: 'board_resolutions',
      },
    ],
  },
  foundation: {
    principalKind: 'foundation',
    defaultPhilRole: 'funder_verified',
    badgeLabel: 'Foundation Room',
    pillBarPlaceholder: 'Ask Phil about grantee rooms, open RFPs, or compliance status',
    starterPrompts: [
      {
        id: 'fnd-grantee-health',
        label: 'Grantee financial assertions',
        prompt: 'Summarize verified financial assertions across active bilateral grantee rooms.',
        cardKey: 'foundation_grantee_rooms',
      },
      {
        id: 'fnd-rfp-pipeline',
        label: 'Open RFP award pool',
        prompt: 'How much of our open RFP pool remains unallocated across program areas?',
        cardKey: 'foundation_rfp_pipeline',
      },
      {
        id: 'fnd-reporting-due',
        label: 'Upcoming grantee milestones',
        prompt: 'List upcoming grantee deliverables and compliance checks with record citations.',
        cardKey: 'foundation_compliance_ledger',
      },
    ],
  },
  corporate: {
    principalKind: 'corporate',
    defaultPhilRole: 'funder_verified',
    badgeLabel: 'Corporate CSR',
    pillBarPlaceholder: 'Ask Phil about CSR match pools, shift holds, or AB 488 status',
    starterPrompts: [
      {
        id: 'corp-shift-holds',
        label: 'Pending volunteer shift holds',
        prompt: 'Show staged team volunteer shift holds and matching grants awaiting approval.',
        cardKey: 'corporate_volunteer_holds',
      },
      {
        id: 'corp-match-budget',
        label: 'Annual match pool utilization',
        prompt: 'How much of our annual employee matching pool is deployed vs remaining?',
        cardKey: 'corporate_match_pool',
      },
      {
        id: 'corp-ab488-check',
        label: 'Verify partner AB 488 status',
        prompt: 'Confirm California AB 488 good-standing verification for partner nonprofits.',
        cardKey: 'corporate_partner_roster',
      },
    ],
  },
  donor: {
    principalKind: 'donor',
    defaultPhilRole: 'donor_self',
    badgeLabel: 'Personal Giving',
    pillBarPlaceholder: 'Ask Phil about your gifts, tax receipts, or volunteer shifts',
    starterPrompts: [
      {
        id: 'donor-tax-receipts',
        label: 'Tax-deductible gift summary',
        prompt: 'Summarize my year-to-date charitable gifts and verified tax receipts.',
        cardKey: 'donor_giving_ledger',
      },
      {
        id: 'donor-impact-updates',
        label: 'Stewardship outcomes',
        prompt: 'What program outcomes have organizations shared for funds I supported?',
        cardKey: 'donor_stewardship_feed',
      },
      {
        id: 'donor-volunteer-shifts',
        label: 'Upcoming volunteer shifts',
        prompt: 'Check my upcoming volunteer shifts and whether any waiver needs my signature.',
        cardKey: 'donor_volunteer_passes',
      },
    ],
  },
  beneficiary: {
    principalKind: 'beneficiary',
    defaultPhilRole: 'volunteer_self',
    badgeLabel: 'Mind Light Pass',
    pillBarPlaceholder: 'Ask Phil about your pass balance, approved categories, or support',
    starterPrompts: [
      {
        id: 'ben-pass-balance',
        label: 'Available pass allowance',
        prompt: 'What is my remaining Mind Light Pass balance and expiration date?',
        cardKey: 'beneficiary_pass_wallet',
      },
      {
        id: 'ben-mcc-categories',
        label: 'Approved merchant categories',
        prompt: 'Which merchant categories are approved on my active pass right now?',
        cardKey: 'beneficiary_mcc_guardrails',
      },
      {
        id: 'ben-zero-pii',
        label: 'Zero-PII privacy check',
        prompt: 'Explain what zero-PII fields are stored on my Mind Light Pass record.',
        cardKey: 'beneficiary_privacy_proof',
      },
    ],
  },
};

export function normalizeStakeholderPrincipalKind(
  value: string | null | undefined,
  fallback: StakeholderPrincipalKind = 'nonprofit',
): StakeholderPrincipalKind {
  const cleaned = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if ((STAKEHOLDER_PRINCIPAL_KINDS as readonly string[]).includes(cleaned)) {
    return cleaned as StakeholderPrincipalKind;
  }
  return fallback;
}

/**
 * Deterministic mapping from `(principalKind, roleTier)` onto `PhilStakeholderRole`.
 * Covers all 6 `StakeholderPrincipalKind` values and all 6 `PhilStakeholderRole` literals.
 */
export function mapPrincipalToPhilRole(
  principalKind: StakeholderPrincipalKind | string | null | undefined,
  roleTier?: StakeholderRoleTier | string | null,
): PhilStakeholderRole {
  const kind = normalizeStakeholderPrincipalKind(principalKind, 'donor');
  const tier = typeof roleTier === 'string' ? roleTier.trim().toLowerCase() : '';

  switch (kind) {
    case 'nonprofit':
      if (STAFF_OR_MEMBER_TIERS.has(tier)) return 'staff_dev';
      return 'ed_admin';
    case 'board':
      return 'board_read';
    case 'foundation':
      return 'funder_verified';
    case 'corporate':
      if (STAFF_OR_MEMBER_TIERS.has(tier) && !LEADERSHIP_TIERS.has(tier)) {
        return 'volunteer_self';
      }
      return 'funder_verified';
    case 'donor':
      return 'donor_self';
    case 'beneficiary':
    default:
      return 'volunteer_self';
  }
}

export function getStakeholderPhilCopy(
  principalKind: StakeholderPrincipalKind | string | null | undefined,
): StakeholderPhilCopyEntry {
  return STAKEHOLDER_PHIL_COPY[normalizeStakeholderPrincipalKind(principalKind, 'nonprofit')];
}

export function getStakeholderPillPlaceholder(
  principalKind: StakeholderPrincipalKind | string | null | undefined,
): string {
  return getStakeholderPhilCopy(principalKind).pillBarPlaceholder;
}

export function getStakeholderStarterPrompts(
  principalKind: StakeholderPrincipalKind | string | null | undefined,
): readonly StakeholderPhilPromptStarter[] {
  return getStakeholderPhilCopy(principalKind).starterPrompts;
}
