/**
 * Pure closed-enum Stakeholder Discipline lens helper for Phil turns.
 *
 * Keeps the user's visible chat bubble 100% clean while forwarding a deterministic,
 * injection-safe `[Multi-Team Channel Context: ...]` role boundary on `userMessageForAgent`
 * when an explicit stakeholder discipline is active.
 * Zero runtime `@api` or React imports so send-handler unit tests with partial `@api` mocks stay pure.
 * Zero `any`, zero em dashes.
 */
import type { StakeholderPrincipalKind } from '@api';

const ALLOWED_DISCIPLINE_KINDS: readonly StakeholderPrincipalKind[] = [
  'nonprofit',
  'board',
  'foundation',
  'corporate',
  'donor',
  'beneficiary',
];

const DISCIPLINE_AGENT_DIRECTIVES: Readonly<Record<StakeholderPrincipalKind, string>> = {
  nonprofit:
    '[Multi-Team Channel Context: Active Stakeholder Discipline = Charities / Nonprofit Staff & Executive Director (ed_admin). Answer from the verified organization record with citations; stage bills, grant narratives, thank-you receipts, and volunteer shifts for human approval, and keep tax/registry filings Human-Only.]',
  board:
    '[Multi-Team Channel Context: Active Stakeholder Discipline = Board Member Fiduciary Oversight (board_read). Answer through a Board Fiduciary lens: prioritize unrestricted vs restricted cash runway, Form 990 Part IX functional ratios, CA AB 488 standing, covenant exceptions, and Human-Only board resolutions. Never disclose client or survivor PII.]',
  foundation:
    '[Multi-Team Channel Context: Active Stakeholder Discipline = Foundation Program Officer (funder_verified). Answer through a Foundation Grantmaker lens: focus on bilateral grantee room financial summaries, Q1-Q4 milestone completion, drawdown clause verification, CA AB 488 / IRS Pub 78 standing, and Human-Only tranche releases with zero client PII.]',
  corporate:
    '[Multi-Team Channel Context: Active Stakeholder Discipline = Corporate CSR & Employee Matching Lead (funder_verified). Answer through a Corporate CSR lens: focus on 1:1 matching pool utilization, team volunteer shift holds, CA AB 488 / IRS Pub 78 charity vetting, consolidated 501(c)(3) receipts, and citation-backed ESG impact proof.]',
  donor:
    '[Multi-Team Channel Context: Active Stakeholder Discipline = Individual Donor & Volunteer Supporter (donor_self). Answer through a Personal Supporter lens: focus on year-to-date charitable gifts, IRS Pub 1771 501(c)(3) tax receipts, 1:1 employer match submissions, verified QR volunteer hours, and Apple Wallet supporter pass check-ins.]',
  beneficiary:
    '[Multi-Team Channel Context: Active Stakeholder Discipline = Household Program Participant / Mind Light Pass Holder (volunteer_self). Answer warmly in plain language through a Household Participant lens: focus on active Mind Light Pass balance, approved merchant categories (grocery, transit, utility), express pantry pickup slots, family workshops, and strict household-private zero-PII protection.]',
};

function isAllowedPrincipalKind(value: unknown): value is StakeholderPrincipalKind {
  return (
    typeof value === 'string' && (ALLOWED_DISCIPLINE_KINDS as readonly string[]).includes(value)
  );
}

export function appendStakeholderDisciplineAgentHint(
  userMessage: string,
  sourceContext: Record<string, unknown> | null | undefined,
): string {
  if (!sourceContext || typeof sourceContext !== 'object') return userMessage;
  if (userMessage.includes('[Multi-Team Channel Context:')) return userMessage;

  const rawKind = sourceContext.viewer_principal_kind;
  if (!isAllowedPrincipalKind(rawKind)) return userMessage;

  const isPreview = sourceContext.stakeholder_discipline_preview === true;
  if (rawKind === 'nonprofit' && !isPreview) return userMessage;

  return `${userMessage}\n\n${DISCIPLINE_AGENT_DIRECTIVES[rawKind]}`;
}
