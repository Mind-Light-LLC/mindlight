import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import type { CardModule } from '@features/widgets';
import type { FinanceCardData } from '../financeCardData';
import {
  asRecord,
  buildFinanceAskPhilPayload,
  buildFinanceCitationsFromData,
  formatUsd,
  launchFinanceSidePortalArtifact,
  type FinanceLiveArtifactPayload,
} from './financeSidePortalBridge';

const sampleCardModule = {
  card: {
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    fixed: false,
    hasSummaryFace: false,
    minSize: { colSpan: 1, rowSpan: 1 },
    defaultSize: { colSpan: 2, rowSpan: 2 },
    maxSize: { colSpan: 4, rowSpan: 2 },
    presets: [],
  },
} as unknown as CardModule;

function makeFinanceData(overrides: Partial<FinanceCardData> = {}): FinanceCardData {
  return {
    nonprofitId: 'org-42',
    nonprofit: { id: 'org-42', name: 'Bay Community Action' },
    cash: {
      bankBalance: 120000,
      cashKnown: true,
      cashAsOf: '2026-11-08T00:00:00Z',
      unrestricted: 90000,
      provenanceCounts: { avgMonthlyBurn: 15000 },
    },
    monthlyBurn: 12000,
    transactions: [{ amount: 400, transaction_type: 'expense', transaction_date: '2026-11-02' }],
    donations: [{ id: 'g1', amount: 2500, status: 'completed', created_at: '2026-11-01' }],
    funds: [{ id: 'f1', name: 'General', type: 'unrestricted', balance: 90000 }],
    pledges: {
      status: 'ready',
      rows: [{ id: 'p1', total_amount: 5000, received_amount: 2000, status: 'active' }],
      retry: () => undefined,
    },
    ...overrides,
  } as unknown as FinanceCardData;
}

afterEach(() => {
  document.getElementById('ml-side-portal-card-workbench-slot')?.remove();
  vi.restoreAllMocks();
});

describe('financeSidePortalBridge', () => {
  it('formats whole-dollar positive and negative USD values cleanly', () => {
    expect(formatUsd(12500.4)).toBe('$12,500');
    expect(formatUsd(-6500)).toBe('-$6,500');
    expect(formatUsd(Number.NaN)).toBe('$0');
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
    expect(asRecord(null)).toEqual({});
  });

  it('dispatches openSidePortal with Finances defaults and closes fallback modal when workbench slot is absent', () => {
    const events: OpenSidePortalDetail[] = [];
    const onEvent = (event: Event) => {
      events.push((event as CustomEvent<OpenSidePortalDetail>).detail);
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onEvent);
    const closePopup = vi.fn();

    const draft: FinanceLiveArtifactPayload = {
      id: 'fin-test-1',
      kind: 'donor_brief',
      artifactKind: 'board-memo',
      eyebrowLabel: 'Finance Triage Brief',
      bodyLabel: 'Exception Summary',
      title: 'Test Finance Brief',
      subject: 'Test Subject',
      fallbackBody: 'Verified summary body',
      prompt: 'Draft a finance brief',
      citations: ['Cash ledger: $120,000'],
      autoStream: true,
    };

    const result = launchFinanceSidePortalArtifact(draft, closePopup);
    window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onEvent);

    expect(result.domainLabel).toBe('Finances');
    expect(result.accentHex).toBe('#22c55e');
    expect(closePopup).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'open',
      tab: 'live_draft',
      liveDraft: {
        id: 'fin-test-1',
        domainLabel: 'Finances',
        accentHex: '#22c55e',
        artifactKind: 'board-memo',
      },
    });
  });

  it('keeps docked card_workbench tab open when #ml-side-portal-card-workbench-slot is mounted', () => {
    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);

    const closePopup = vi.fn();
    const payload = buildFinanceAskPhilPayload(sampleCardModule, makeFinanceData());
    launchFinanceSidePortalArtifact(payload, closePopup);

    expect(closePopup).not.toHaveBeenCalled();
  });

  it('builds grounded Finance citations and Ask Phil brief without fabricated figures', () => {
    const citations = buildFinanceCitationsFromData(makeFinanceData());
    expect(citations).toEqual(
      expect.arrayContaining([
        'Cash ledger: $120,000 bank balance ($90,000 free to spend)',
        'Balances recorded as of 2026-11-08',
        'Recorded monthly burn pace: $15,000/month',
        'Transactions feed: 1 recorded (1 awaiting coding)',
        'Pledges receivable: 1 active ($3,000 remaining)',
      ]),
    );

    const emptyPayload = buildFinanceAskPhilPayload(
      sampleCardModule,
      makeFinanceData({
        cash: { cashKnown: false } as FinanceCardData['cash'],
        monthlyBurn: 0,
        transactions: [],
        donations: [],
        funds: [],
        pledges: { status: 'idle', rows: [], retry: () => undefined },
      }),
    );
    expect(emptyPayload.citations).toEqual([
      'Finance workspace: awaiting connected bank, books, or recorded entries',
    ]);
    expect(emptyPayload.domainLabel).toBe('Finances');
    expect(emptyPayload.accentHex).toBe('#22c55e');
  });
});
