import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import {
  DisbursementsDataValue,
  type DisbursementsDataContextValue,
} from '../DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from '../disbursementsProjection';
import { APPROVAL_TRAIL_CARD, BANK_AND_BOOKS_CARD, PAYEES_CARD } from './disbursementLedgerCards';
import {
  useApprovalTrailExpanded,
  useBankAndBooksExpanded,
  usePayeesExpanded,
} from './disbursementLedgerDossierExpanded';

const MODEL = {
  freshnessLabel: 'Bank synced Nov 26, 2026',
  landlordAndUtilityCount: 2,
  missingW9Count: 1,
  allStagedRequestRows: [
    {
      id: 'req-1',
      payeeName: 'Oak Properties',
      residentLabel: 'Household A',
      payeeForResident: 'Oak Properties for Household A',
      amountCents: 250_000,
      amountFormatted: '$2,500',
      fundName: 'Housing Fund',
      status: 'submitted',
      lockState: 'blocked',
      lockChipLabel: 'Missing W-9',
      proofOrBlockText: 'Missing W-9',
      blockingReasons: ['Missing W-9'],
      requestedBy: 'u-1',
      requesterName: 'Maya',
      requesterInitials: 'M',
      selfApprovalBlocked: false,
      canRelease: false,
      releaseBlockedReason: 'Missing W-9',
    },
  ],
  bankAndBooksRows: [
    {
      key: 'bank',
      label: 'Operating Checking',
      connected: true,
      syncLabel: 'Synced Nov 26',
    },
  ],
  approvalTrailRows: [
    {
      id: 'tr-1',
      payeeName: 'Oak Properties',
      residentLabel: 'Household A',
      amountCents: 250_000,
      amountFormatted: '$2,500',
      dateLabel: 'Nov 25, 2026',
      requesterName: 'Maya Caseworker',
      approverName: 'Director Lee',
      approverInitials: 'DL',
      receiptHash: 'sha256:abc123',
      fundName: 'Housing Fund',
    },
  ],
} as unknown as DisbursementsSurfaceModel;

function wrap(overrides: Partial<DisbursementsDataContextValue> = {}) {
  const value = {
    nonprofitId: 'org-1',
    loading: false,
    error: null,
    model: MODEL,
    openReviewModal: vi.fn(),
    openDrawdownModal: vi.fn(),
    approveRequest: vi.fn(),
    retry: vi.fn(),
    ...overrides,
  } as unknown as DisbursementsDataContextValue;
  return ({ children }: { children: ReactNode }) => (
    <DisbursementsDataValue value={value}>{children}</DisbursementsDataValue>
  );
}

const makeCtx = (
  card: ExpandedStencilContext['card'],
  visibility: 'full' | 'summary' = 'full',
): ExpandedStencilContext => ({
  card,
  page: 'finances',
  visibility,
  orgKey: 'org-1',
  collapse: vi.fn(),
  open: vi.fn(),
});

describe('disbursementLedgerDossierExpanded', () => {
  it('builds payees, bank-and-books, and approval-trail dossier models in full and summary modes', () => {
    const payees = renderHook(() => usePayeesExpanded(makeCtx(PAYEES_CARD.card)), {
      wrapper: wrap(),
    });
    expect(payees.result.current.items.length).toBeGreaterThan(0);
    expect(
      payees.result.current.detail?.pairs.some((p) => p.value === '2 landlord and utility payees'),
    ).toBe(true);

    const payeesSummary = renderHook(
      () => usePayeesExpanded(makeCtx(PAYEES_CARD.card, 'summary')),
      { wrapper: wrap() },
    );
    expect(payeesSummary.result.current.items[0]?.title).not.toContain('Oak Properties');

    const bank = renderHook(() => useBankAndBooksExpanded(makeCtx(BANK_AND_BOOKS_CARD.card)), {
      wrapper: wrap(),
    });
    expect(bank.result.current.items.length).toBeGreaterThan(0);

    const trail = renderHook(() => useApprovalTrailExpanded(makeCtx(APPROVAL_TRAIL_CARD.card)), {
      wrapper: wrap(),
    });
    expect(trail.result.current.items.length).toBeGreaterThan(0);
  });
});
