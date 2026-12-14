import { describe, expect, it } from 'vitest';
import type { AssistanceRequest } from '@api/domains/disbursements';
import type { DisbursementsBorrowedSnapshot } from '@features/financials';
import {
  WORKSPACE_COLOR_OPTIONS,
  WORKSPACE_ICON_OPTIONS,
  inferWorkspaceVisualIdentity,
} from '@lib/workspaceVisualIdentity';
import { isCaseRecordCard } from '../cardVisibility';
import { CARD_KEY_PATTERN } from '../gridTypes';
import rawLiheap from './blueprints/liheap-verification.json';
import { getWorkspaceBlueprintById } from './blueprints';
import {
  LIHEAP_PACK_ID,
  canRequestLiheapDocuments,
  formatLiheapDollars,
  mapApplicationsByStageCard,
  mapAssistancePaidVsAllocationCard,
  mapLiheapBlueprintCard,
  mapPaymentProofCard,
  mapVerificationsExpiringCard,
  mapWeatherizationReferralsCard,
  requestDocumentsPrompt,
} from './models/liheapModel';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { stripToStructure } from './stripToStructure';

function makePaidRequest(overrides: Partial<AssistanceRequest> = {}): AssistanceRequest {
  return {
    id: 'P-0301',
    nonprofitId: 'np-1',
    householdId: 'hh-1',
    householdName: 'Confidential Household Name',
    householdRestricted: true,
    enrollmentId: null,
    programId: 'prog-1',
    receiptId: 'rcpt-1',
    fundId: 'fund-liheap',
    fundName: 'LIHEAP fund',
    fundExpiresAt: '2027-09-30',
    fundRestrictionType: 'temporarily_restricted',
    fundBalanceDollars: 510_000,
    payeeKind: 'utility',
    payeeName: 'Pacific Gas & Electric',
    payeeVendorId: 'v-1',
    payeeVendorW9Status: 'verified',
    amountCents: 265_000,
    currency: 'USD',
    purpose: 'LIHEAP winter electric bill',
    status: 'paid',
    requestedBy: 'u-mo',
    approvedBy: 'u-dk',
    approvedAt: '2026-12-01T10:00:00Z',
    paidAt: '2026-12-01T12:00:00Z',
    decisionReason: null,
    createdAt: '2026-11-30T10:00:00Z',
    updatedAt: '2026-12-01T12:00:00Z',
    ...overrides,
  };
}

function makeBorrowedSnapshot(
  requests: AssistanceRequest[],
  fundOverrides: { fundName?: string; spentDollars?: number; awardDollars?: number } = {},
): DisbursementsBorrowedSnapshot {
  const spentDollars = fundOverrides.spentDollars ?? 612_000;
  const awardDollars = fundOverrides.awardDollars ?? 1_100_000;
  return {
    state: 'ready',
    errorMessage: null,
    retry: async () => undefined,
    model: {
      requests: [],
      stagedCount: 0,
      stagedDollars: 0,
      readyCount: 0,
      blockedCount: 0,
      blockingBreakdown: [],
      approvalTrailRows: [],
      proofBackedFunds: [
        {
          fundId: 'fund-liheap',
          fundName: fundOverrides.fundName ?? 'LIHEAP fund',
          spentDollars,
          awardDollars,
          spentPercent: Math.round((spentDollars / Math.max(1, awardDollars)) * 100),
          proofBackedPercent: 100,
        },
      ],
      clawbackRisk: {
        atRiskAmountCents: 0,
        atRiskCount: 0,
        windowDays: 30,
        earliestExpiry: null,
        items: [],
      },
      waitingOnSecondApprover: { count: 0, totalAmountCents: 0, items: [] },
      drawdownPacket: {
        paidCount: requests.length,
        paidAmountCents: requests.reduce((s, r) => s + r.amountCents, 0),
        proofBackedCount: requests.length,
        proofBackedPercent: 100,
        readyForDrawdown: true,
      },
      payees: {
        totalPayees: 1,
        w9ReadyCount: 1,
        w9MissingCount: 0,
        missingPayees: [],
      },
    },
    overview: {
      requests,
      evaluatedRequests: [],
      stagedAmountCents: 0,
      stagedCount: 0,
      blockedCount: 0,
      readyCount: 0,
      clawbackRisk: {
        atRiskAmountCents: 0,
        atRiskCount: 0,
        windowDays: 30,
        earliestExpiry: null,
        items: [],
      },
      waitingOnSecondApprover: { count: 0, totalAmountCents: 0, items: [] },
      drawdownPacket: {
        paidCount: requests.length,
        paidAmountCents: requests.reduce((s, r) => s + r.amountCents, 0),
        proofBackedCount: requests.length,
        proofBackedPercent: 100,
        readyForDrawdown: true,
      },
      payees: {
        totalPayees: 1,
        w9ReadyCount: 1,
        w9MissingCount: 0,
        missingPayees: [],
      },
      households: [],
    },
  };
}

describe('liheap-verification blueprint pack', () => {
  const blueprint = parseBlueprint(rawLiheap);

  it('parses cleanly, auto-discovers by id, and sets explicit iconId audit and colorId cases', () => {
    expect(blueprint.id).toBe(LIHEAP_PACK_ID);
    expect(getWorkspaceBlueprintById(LIHEAP_PACK_ID)?.id).toBe(LIHEAP_PACK_ID);
    expect(blueprint.workspace.iconId).toBe('audit');
    expect(blueprint.workspace.colorId).toBe('cases');
    expect(WORKSPACE_ICON_OPTIONS.some((o) => o.id === blueprint.workspace.iconId)).toBe(true);
    expect(WORKSPACE_COLOR_OPTIONS.some((o) => o.id === blueprint.workspace.colorId)).toBe(true);

    // Explicit ids are required because name inference does not land on Case Blue.
    const inferred = inferWorkspaceVisualIdentity({ name: blueprint.workspace.name });
    expect(inferred.colorId).not.toBe('cases');
  });

  it('satisfies card key, grid size, group, and case-record invariants', () => {
    expect(blueprint.cards).toHaveLength(5);
    for (const card of blueprint.cards) {
      expect(CARD_KEY_PATTERN.test(card.key)).toBe(true);
      expect(isCaseRecordCard({ key: card.key })).toBe(false);
    }

    const plan = packToPlan(blueprint);
    expect(plan.seeds).toEqual([
      { key: 'applications-by-stage', size: { colSpan: 2, rowSpan: 2 } },
      { key: 'verifications-expiring', size: { colSpan: 2, rowSpan: 2 } },
      { key: 'assistance-paid-vs-allocation', size: { colSpan: 2, rowSpan: 1 } },
      { key: 'payment-proof', size: { colSpan: 2, rowSpan: 2 } },
      { key: 'weatherization-referrals', size: { colSpan: 2, rowSpan: 1 } },
    ]);
    const accessGroups = blueprint.cards.map((c) => {
      const accessRow = c.rows?.find((r) => r.kind === 'access');
      return typeof accessRow?.group === 'string' ? accessRow.group : c.group;
    });
    expect(accessGroups).toEqual([
      'programs',
      'programs',
      'money-totals',
      'money-totals',
      'programs',
    ]);
  });

  it('contains zero em dashes or en dashes anywhere in the blueprint JSON', () => {
    const serialized = JSON.stringify(rawLiheap);
    expect(serialized).not.toMatch(/[\u2013\u2014]/);
  });

  it('strips all sample rows, names, and counts via stripToStructure (leak guard)', () => {
    const stripped = stripToStructure(blueprint);
    const serialized = JSON.stringify(stripped);
    for (const forbidden of [
      'Sierra Foothills',
      'Marisol Ortega',
      'Daniel Kim',
      'Ruth Tanaka',
      'Grace Whitfield',
      'A-1182',
      'P-0219',
      '$612,000',
      '65120000',
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
    for (const card of stripped.cards) {
      expect(card.rows).toBeUndefined();
      expect(card.headline).toBeUndefined();
    }
    for (const list of stripped.lists) {
      expect(list.rowCount).toBeUndefined();
    }
  });
});

describe('liheapModel pure mappers', () => {
  const blueprint = parseBlueprint(rawLiheap);
  const byKey = (key: string) => blueprint.cards.find((c) => c.key === key)!;

  it('maps Applications by stage with percent then dollars and count-based widths', () => {
    const model = mapApplicationsByStageCard(byKey('applications-by-stage'));
    expect(model.headlineValue).toBe('233');
    expect(model.headlineUnit).toBe('approved');
    expect(model.headPill).toEqual({ label: '14 approved, not paid yet', tone: 'warn' });
    expect(model.markModel.mark).toBe('funnel');
    if (model.markModel.mark === 'funnel') {
      expect(model.markModel.stages).toEqual([
        { label: 'Submitted', count: 410, amountLabel: '100%', pct: 100 },
        { label: 'Documents complete', count: 296, amountLabel: '72%', pct: 72.2 },
        { label: 'Income verified', count: 251, amountLabel: '61%', pct: 61.2 },
        { label: 'Approved', count: 233, amountLabel: '$651,200', pct: 56.8 },
        { label: 'Paid', count: 219, amountLabel: '$612,000', pct: 53.4 },
      ]);
    }
    expect(formatLiheapDollars(265_000)).toBe('$2,650');
  });

  it('maps Assistance paid vs allocation with awardDollars and rounded 56% width', () => {
    const card = byKey('assistance-paid-vs-allocation');
    const sampleModel = mapAssistancePaidVsAllocationCard(card);
    expect(sampleModel.headlineValue).toBe('$612,000');
    expect(sampleModel.headlineUnit).toBe('paid to utilities');
    expect(sampleModel.headPill).toEqual({ label: '$488,000 left', tone: 'ok' });
    expect(sampleModel.markModel.mark).toBe('meters');
    if (sampleModel.markModel.mark === 'meters') {
      expect(sampleModel.markModel.items[0]?.pct).toBe(56);
      expect(sampleModel.markModel.items[0]?.valueText).toBe('$612,000 of $1,100,000 · 56%');
    }

    const borrowed = makeBorrowedSnapshot([makePaidRequest()], {
      spentDollars: 612_000,
      awardDollars: 1_100_000,
    });
    const liveModel = mapAssistancePaidVsAllocationCard(card, borrowed);
    expect(liveModel.headPill).toEqual({ label: '$488,000 left', tone: 'ok' });
    if (liveModel.markModel.mark === 'meters') {
      expect(liveModel.markModel.items[0]?.pct).toBe(56);
    }

    const missingFund = makeBorrowedSnapshot([], { fundName: 'General fund' });
    const needsData = mapAssistancePaidVsAllocationCard(card, missingFund);
    expect(needsData.empty).toBe(true);
    expect(needsData.cannotShow?.primary.label).toBe('Link a fund');
  });

  it('enforces Locked vs Missing receipt logic and hides household names in Payment proof', () => {
    const card = byKey('payment-proof');
    const lockedReq = makePaidRequest({ id: 'P-0301', receiptId: 'rcpt-approved' });
    const revokedReq = makePaidRequest({ id: 'P-0302', receiptId: 'rcpt-revoked' });
    const sameApproverReq = makePaidRequest({
      id: 'P-0303',
      requestedBy: 'u-mo',
      approvedBy: 'u-mo',
      receiptId: 'rcpt-approved',
    });
    const unpaidDraft = makePaidRequest({ id: 'P-0304', status: 'approved' });

    const snapshot = makeBorrowedSnapshot([lockedReq, revokedReq, sameApproverReq, unpaidDraft]);
    const model = mapPaymentProofCard(card, {
      disbursements: snapshot,
      receiptStatusById: { 'rcpt-approved': 'approved', 'rcpt-revoked': 'revoked' },
      teamDisplayNamesById: { 'u-mo': 'Marisol Ortega', 'u-dk': 'Daniel Kim' },
    });

    expect(model.headlineValue).toBe('3');
    expect(model.headPill).toEqual({ label: '2 missing proof', tone: 'warn' });
    expect(JSON.stringify(model)).not.toContain('Confidential Household Name');
    if (model.markModel.mark === 'table') {
      const receiptCells = model.markModel.rows.map((r) => r.cells[4]);
      expect(receiptCells).toEqual([
        { kind: 'pill', label: 'Locked', tone: 'ok' },
        { kind: 'pill', label: 'Missing', tone: 'warn' },
        { kind: 'pill', label: 'Missing', tone: 'warn' },
      ]);
    }

    const summary = mapPaymentProofCard(card, {
      disbursements: snapshot,
      visibility: 'summary',
    });
    expect(summary.headPill).toEqual({
      label: 'Payment details: directors and finance only',
      tone: 'quiet',
      icon: 'lock',
    });
    if (summary.markModel.mark === 'table') {
      expect(summary.markModel.rows).toHaveLength(0);
    }
  });

  it('gates Request documents to tier 4 or better and not auditor, with UTC window filtering', () => {
    expect(canRequestLiheapDocuments({ tier: 0 })).toBe(true);
    expect(canRequestLiheapDocuments({ tier: 4, isAuditor: false })).toBe(true);
    expect(canRequestLiheapDocuments({ tier: 4, isAuditor: true })).toBe(false);
    expect(canRequestLiheapDocuments({ tier: 5, isAuditor: false })).toBe(false);
    expect(canRequestLiheapDocuments({ tier: 6, isAuditor: false })).toBe(false);

    const card = byKey('verifications-expiring');
    const model = mapVerificationsExpiringCard(card, {
      asOf: '2026-12-02',
      viewer: { tier: 4, isAuditor: false },
      verifications: [
        {
          applicationId: 'A-PAST',
          lastVerifiedOn: '2025-12-01',
          goodThrough: '2026-12-01',
          documentRequestSentOn: null,
        },
        {
          applicationId: 'A-TODAY',
          lastVerifiedOn: '2025-12-02',
          goodThrough: '2026-12-02',
          documentRequestSentOn: null,
        },
        {
          applicationId: 'A-EDGE',
          lastVerifiedOn: '2025-12-16',
          goodThrough: '2026-12-16',
          documentRequestSentOn: '2026-12-01',
        },
        {
          applicationId: 'A-LATE',
          lastVerifiedOn: '2025-12-17',
          goodThrough: '2026-12-17',
          documentRequestSentOn: null,
        },
      ],
    });
    expect(model.headlineValue).toBe('2');
    if (model.markModel.mark === 'table') {
      expect(model.markModel.rows.map((r) => r.id)).toEqual(['A-TODAY', 'A-EDGE']);
      expect(model.markModel.rows[0]?.cells[2]).toEqual({ kind: 'warn', text: 'Dec 2 · today' });
      expect(model.markModel.rows[0]?.cells[3]).toMatchObject({
        kind: 'action',
        label: 'Request documents',
      });
    }

    const auditorView = mapVerificationsExpiringCard(card, {
      viewer: { tier: 2, isAuditor: true },
    });
    if (auditorView.markModel.mark === 'table') {
      expect(auditorView.markModel.columns).toHaveLength(3);
      expect(auditorView.markModel.rows[0]?.cells).toHaveLength(3);
    }

    expect(requestDocumentsPrompt('A-1182')).toContain('send nothing until I approve it');
  });

  it('maps Weatherization referrals to a two-button dashed card with no source line', () => {
    const model = mapWeatherizationReferralsCard(byKey('weatherization-referrals'));
    expect(model.empty).toBe(true);
    expect(model.groundedFooter).toBe('');
    expect(model.cannotShow?.primary.label).toBe('Create a Referrals list');
    expect(model.cannotShow?.secondary?.label).toBe('Import a spreadsheet');
    expect(mapLiheapBlueprintCard(byKey('weatherization-referrals'), blueprint)?.empty).toBe(true);
  });
});
