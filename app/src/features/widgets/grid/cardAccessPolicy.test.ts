import { describe, expect, it } from 'vitest';
import {
  AUDITOR_READ_ONLY_CARD_POLICY,
  CASEWORKER_HOUSEHOLD_CARD_POLICY,
  DUAL_APPROVER_DISBURSEMENT_CARD_POLICY,
  INCOME_VERIFICATION_EVIDENCE_CARD_POLICY,
  cardAccessViewOnly,
  checkComposePolicyError,
  evaluateCardAccessPolicy,
  hasAssignedCaseAccess,
  inferPromptCardAccessPolicy,
  isAuditorViewer,
  type CardAccessDecision,
  type CardAccessDenialReason,
  type CardAccessPolicy,
} from './cardAccessPolicy';
import { canOpenCard, cardViewerForRole, cardVisibility } from './cardVisibility';
import { defineCard } from './cardSizes';

describe('CardAccessPolicy per-card clearance and confidential-case RBAC', () => {
  it('enforces caseworker-only household cards with assigned-case clearance and denies board/auditor/unassigned seats', () => {
    const householdCard = defineCard({
      key: 'cases.household-intake',
      title: 'Household intake record',
      page: 'cases',
      group: 'programs',
      hasSummaryFace: true,
      size: 'fixed',
      accessPolicy: CASEWORKER_HOUSEHOLD_CARD_POLICY,
    });

    const assignedCaseworker = {
      ...cardViewerForRole('case_manager'),
      assignedCaseIds: ['case-101'],
    };
    expect(hasAssignedCaseAccess(assignedCaseworker)).toBe(true);
    expect(evaluateCardAccessPolicy(householdCard.accessPolicy, assignedCaseworker)).toEqual({
      allowed: true,
      reason: null,
      readOnly: false,
      readOnlyActor: null,
      message: null,
    } satisfies CardAccessDecision);
    expect(cardVisibility(householdCard, assignedCaseworker)).toBe('full');
    expect(canOpenCard(householdCard, assignedCaseworker)).toBe(true);

    const unassignedCaseworker = cardViewerForRole('case_manager');
    const unassignedRes = evaluateCardAccessPolicy(
      householdCard.accessPolicy,
      unassignedCaseworker,
    );
    const expectedReason: CardAccessDenialReason = 'assigned_case_required';
    expect(unassignedRes.allowed).toBe(false);
    expect(unassignedRes.reason).toBe(expectedReason);
    expect(cardVisibility(householdCard, unassignedCaseworker)).toBe('hidden');
    expect(canOpenCard(householdCard, unassignedCaseworker)).toBe(false);

    for (const deniedRole of ['board_member', 'board_chair', 'volunteer', 'intern', 'auditor']) {
      const spoofedAssigned = {
        ...cardViewerForRole(deniedRole),
        assignedCaseAccess: true,
      };
      expect(evaluateCardAccessPolicy(householdCard.accessPolicy, spoofedAssigned).allowed).toBe(
        false,
      );
      expect(cardVisibility(householdCard, spoofedAssigned)).toBe('hidden');
    }
  });

  it('enforces dual-approver disbursement capability and auditor read-only mode', () => {
    const disbursementCard = defineCard({
      key: 'proof-locked-disbursements',
      title: 'Proof-locked disbursements',
      page: 'finances',
      group: 'accounts-and-payroll',
      hasSummaryFace: true,
      size: 'fixed',
      accessPolicy: DUAL_APPROVER_DISBURSEMENT_CARD_POLICY,
    });

    const clearedFinance = {
      ...cardViewerForRole('finance'),
      capabilities: ['disbursement.dual_approve'],
    };
    expect(canOpenCard(disbursementCard, clearedFinance)).toBe(true);
    expect(cardAccessViewOnly(disbursementCard, clearedFinance)).toBeNull();

    const unclearedFinance = cardViewerForRole('finance');
    expect(evaluateCardAccessPolicy(disbursementCard.accessPolicy, unclearedFinance).reason).toBe(
      'missing_capability',
    );
    expect(cardVisibility(disbursementCard, unclearedFinance)).toBe('hidden');

    const clearedAuditor = {
      ...cardViewerForRole('auditor'),
      capabilities: ['disbursement.dual_approve'],
    };
    expect(isAuditorViewer(clearedAuditor)).toBe(true);
    expect(cardVisibility(disbursementCard, clearedAuditor)).toBe('summary');
    expect(cardAccessViewOnly(disbursementCard, clearedAuditor)).toBe('Finance Approvers');
  });

  it('enforces income-verification evidence capability and auditor read-only audit cards', () => {
    const evidenceCard = defineCard({
      key: 'income-verification-evidence',
      title: 'Income verification evidence',
      page: 'verification',
      group: 'money-totals',
      hasSummaryFace: true,
      size: 'fixed',
      accessPolicy: INCOME_VERIFICATION_EVIDENCE_CARD_POLICY,
    });
    expect(cardVisibility(evidenceCard, cardViewerForRole('case_manager'))).toBe('hidden');
    expect(
      cardVisibility(evidenceCard, {
        ...cardViewerForRole('case_manager'),
        capabilities: ['verification.read_evidence'],
      }),
    ).toBe('summary');

    const auditCard = defineCard({
      key: 'audit-receipts',
      title: 'Audit trail receipts',
      page: 'auditing',
      group: 'money-totals',
      hasSummaryFace: true,
      size: 'fixed',
      accessPolicy: AUDITOR_READ_ONLY_CARD_POLICY,
    });
    expect(cardVisibility(auditCard, cardViewerForRole('staff'))).toBe('hidden');
    expect(cardVisibility(auditCard, cardViewerForRole('auditor'))).toBe('full');
    expect(cardAccessViewOnly(auditCard, cardViewerForRole('auditor'))).toBe(
      'Compliance Leadership',
    );
  });

  it('infers and enforces safety-net compose policies fail-closed', () => {
    const inferred: CardAccessPolicy | undefined = inferPromptCardAccessPolicy(
      'Show assigned households case notes',
      'cases_caseload',
    );
    expect(inferred?.requiresAssignedCaseAccess).toBe(true);
    expect(
      checkComposePolicyError({
        prompt: 'Show assigned households case notes',
        viewer: cardViewerForRole('case_manager'),
        dataset: 'cases_caseload',
      }),
    ).toContain('assigned caseworker');
    expect(
      checkComposePolicyError({
        prompt: 'Create a task to triage cases',
        viewer: cardViewerForRole('auditor'),
        isTask: true,
      }),
    ).toContain('read-only');
  });
});
