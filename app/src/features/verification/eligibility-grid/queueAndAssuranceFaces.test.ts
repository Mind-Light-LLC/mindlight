import { describe, expect, it } from 'vitest';
import { cardSize } from '@features/widgets';
import {
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import {
  assuranceTiersChartModel,
  programRulePacksChecklistModel,
  verificationQueueActionsModel,
  waitingForApprovalFigureModel,
} from './queueAndAssuranceFaces';

const NOW = new Date('2026-11-20T12:00:00Z');

function makeOverview(): VerificationOverview {
  const receipts = [
    {
      id: 'rec-1',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Alvarez Household',
      householdRestricted: false,
      applicantPersonId: 'p-1',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Rent Relief',
      consentId: 'c-1',
      incomeBand: '<=50% AMI',
      incomeBasis: 'ami' as const,
      incomePercent: 40,
      householdSize: 3,
      assuranceTier: 1 as const,
      source: 'bank' as const,
      receiptHash: 'a'.repeat(64),
      status: 'pending' as const,
      approvedBy: null,
      approvedAt: null,
      expiresAt: null,
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-1',
      createdAt: '2026-11-20T06:00:00Z',
      updatedAt: '2026-11-20T06:00:00Z',
    },
    {
      id: 'rec-2',
      nonprofitId: 'np-1',
      householdId: 'hh-2',
      householdName: 'Brooks Household',
      householdRestricted: false,
      applicantPersonId: 'p-2',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Rent Relief',
      consentId: 'c-2',
      incomeBand: '<=80% AMI',
      incomeBasis: 'ami' as const,
      incomePercent: 65,
      householdSize: 2,
      assuranceTier: 1 as const,
      source: 'payroll' as const,
      receiptHash: 'b'.repeat(64),
      status: 'approved' as const,
      approvedBy: 'sup-1',
      approvedAt: '2026-11-15T00:00:00Z',
      expiresAt: '2027-02-15T00:00:00Z',
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-1',
      createdAt: '2026-11-15T00:00:00Z',
      updatedAt: '2026-11-15T00:00:00Z',
    },
  ];
  const documentRequests = [
    {
      id: 'doc-1',
      nonprofitId: 'np-1',
      personId: 'p-3',
      householdId: 'hh-3',
      enrollmentId: null,
      checklistItemId: null,
      documentKind: 'income_verification',
      label: 'Income verification',
      status: 'requested' as const,
      linkTokenSha256: 'c'.repeat(64),
      linkExpiresAt: '2026-11-27T00:00:00Z',
      storagePath: null,
      requestedBy: 'staff-1',
      requestedAt: '2026-11-19T00:00:00Z',
      receivedAt: null,
      decidedBy: null,
      decidedAt: null,
      decisionReason: null,
      createdAt: '2026-11-19T00:00:00Z',
      updatedAt: '2026-11-19T00:00:00Z',
    },
  ];
  const incomeLimits = [
    {
      id: 'lim-1',
      nonprofitId: 'np-1',
      programId: 'prog-1',
      programName: 'Rent Relief',
      incomeBasis: 'fpl' as const,
      maxPercent: 200,
      householdSize: null,
      areaLabel: null,
      proofValidDays: 90,
      sourceLabel: null,
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  return {
    receipts,
    passes: [],
    consents: [],
    incomeLimits,
    documentRequests,
    households: [],
    queue: computeVerificationQueueSummary(receipts, documentRequests, NOW),
    assuranceTiers: computeAssuranceTierShares(receipts, NOW),
    expiringProofs: computeExpiringProofs(receipts, documentRequests, NOW),
    emergencyExceptions: computeEmergencyExceptions(receipts, [], NOW),
    walletPasses: computeWalletPassCounts([], [], [], NOW),
  };
}

describe('queueAndAssuranceFaces', () => {
  it('builds verificationQueueActionsModel with plain-language details and hides PII in summary', () => {
    const overview = makeOverview();
    const full = verificationQueueActionsModel(overview, { visibility: 'full' });
    expect(full.total).toBe(2);
    expect(full.unit).toContain('1 ready to approve · 1 in progress');
    expect(full.items).toHaveLength(2);
    expect(full.items[0]?.title).toBe('Alvarez Household');
    expect(full.items[1]?.detail).toContain('Pending income band');
    expect(full.items[1]?.detail).not.toContain('Pending % AMI');

    const summary = verificationQueueActionsModel(overview, { visibility: 'summary' });
    expect(summary.total).toBe(2);
    expect(summary.items).toEqual([]);
    expect(summary.action).toBeUndefined();

    const empty = verificationQueueActionsModel(null, { visibility: 'full' });
    expect(empty.total).toBe(0);
    expect(empty.items).toEqual([]);
  });

  it('builds waitingForApprovalFigureModel for pending vs clear queues', () => {
    const overview = makeOverview();
    const full = waitingForApprovalFigureModel(overview, { visibility: 'full' });
    expect(full.value).toEqual({ display: '1', unit: 'receipt', zero: false });
    expect(full.status).toEqual({ label: 'Oldest wait 6h', tone: 'warn' });
    expect(full.action).toEqual({ label: 'Approve pending' });

    const summary = waitingForApprovalFigureModel(overview, { visibility: 'summary' });
    expect(summary.action).toBeUndefined();

    const zero = waitingForApprovalFigureModel(null, { visibility: 'full' });
    expect(zero.value.zero).toBe(true);
    expect(zero.status?.tone).toBe('ok');
  });

  it('builds assuranceTiersChartModel as donut rings and empties safely on zero verified', () => {
    const overview = makeOverview();
    const chart = assuranceTiersChartModel(overview, { visibility: 'full' });
    expect(chart.headline).toEqual({ display: '1', unit: 'verified', zero: false });
    expect(chart.plot.variant).toBe('donut');
    if (chart.plot.variant === 'donut') {
      expect(chart.plot.rings.map((r) => r.id)).toEqual(['tier-1', 'tier-2', 'tier-3']);
      expect(chart.plot.rings[0]?.pct).toBe(100);
    }

    const summary = assuranceTiersChartModel(overview, { visibility: 'summary' });
    expect(summary.line).toBe('Totals only.');
    expect(summary.action).toBeUndefined();

    const empty = assuranceTiersChartModel(null, { visibility: 'full' });
    expect(empty.headline.zero).toBe(true);
    if (empty.plot.variant === 'donut') {
      expect(empty.plot.rings).toEqual([]);
    }
  });

  it('builds programRulePacksChecklistModel and strips program details in summary', () => {
    const overview = makeOverview();
    const full = programRulePacksChecklistModel(overview, { visibility: 'full' });
    expect(full.done).toBe(1);
    expect(full.total).toBe(1);
    expect(full.items[0]).toMatchObject({
      id: 'lim-1',
      title: 'Rent Relief',
      detail: '<=200% FPL',
      due: '90 days',
      state: 'done',
    });
    expect(full.action).toEqual({ label: 'Edit rules' });

    const summary = programRulePacksChecklistModel(overview, { visibility: 'summary' });
    expect(summary.items).toEqual([]);
    expect(summary.action).toBeUndefined();

    expect(cardSize(2, 1)).toEqual({ colSpan: 2, rowSpan: 1 });
  });
});
