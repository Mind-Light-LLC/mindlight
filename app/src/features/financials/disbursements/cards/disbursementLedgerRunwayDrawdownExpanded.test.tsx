import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import {
  DisbursementsDataValue,
  type DisbursementsDataContextValue,
} from '../DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from '../disbursementsProjection';
import { DISBURSEMENT_RUNWAY_CARD, NEXT_DRAWDOWN_CARD } from './disbursementLedgerCards';
import {
  useDisbursementRunwayExpanded,
  useNextDrawdownExpanded,
} from './disbursementLedgerRunwayDrawdownExpanded';

const MODEL = {
  runwayMonths: 4.5,
  runwayHeadline: '4.5 mo',
  runwaySeries: [120_000, 100_000, 82_000, 64_000],
  runwayAxis: ['Nov', 'Dec', 'Jan', 'Feb'],
  nextDrawdownDollars: 18_500,
  nextDrawdownDueLabel: 'Dec 15, 2026',
  nextDrawdownReceiptCount: 6,
  nextDrawdownExcludedCount: 1,
  nextDrawdownHashes: ['sha256:aaa', 'sha256:bbb'],
  proofBackedFunds: [
    {
      id: 'f-1',
      name: 'CalWORKs Housing',
      allocatedDollars: 100_000,
      spentDollars: 40_000,
      remainingDollars: 60_000,
      spentPct: 40,
      endDateLabel: 'Jun 2027',
    },
  ],
} as unknown as DisbursementsSurfaceModel;

function wrap(overrides: Partial<DisbursementsDataContextValue> = {}) {
  const value = {
    nonprofitId: 'org-1',
    loading: false,
    error: null,
    model: MODEL,
    openDrawdownModal: vi.fn(),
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

describe('disbursementLedgerRunwayDrawdownExpanded', () => {
  it('builds disbursement-runway area graph and next-drawdown creator studio models', () => {
    const runway = renderHook(
      () => useDisbursementRunwayExpanded(makeCtx(DISBURSEMENT_RUNWAY_CARD.card)),
      { wrapper: wrap() },
    );
    expect(runway.result.current.graph?.kind).toBe('area');

    const openDrawdownModal = vi.fn();
    const drawdown = renderHook(() => useNextDrawdownExpanded(makeCtx(NEXT_DRAWDOWN_CARD.card)), {
      wrapper: wrap({ openDrawdownModal }),
    });
    expect(drawdown.result.current.fields.length).toBeGreaterThan(0);
    expect(drawdown.result.current.actions.length).toBeGreaterThan(0);
  });
});
