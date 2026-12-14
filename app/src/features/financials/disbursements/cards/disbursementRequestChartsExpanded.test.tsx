import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import {
  DisbursementsDataValue,
  type DisbursementsDataContextValue,
} from '../DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from '../disbursementsProjection';
import { FUND_BURN_CARD, PROOF_BACKED_FUNDS_CARD } from './disbursementRequestCards';
import {
  useFundBurnExpanded,
  useProofBackedFundsExpanded,
} from './disbursementRequestChartsExpanded';

const MODEL = {
  proofBackedFunds: [
    {
      fundId: 'f-1',
      fundName: 'CalWORKs Housing',
      awardDollars: 100_000,
      spentDollars: 45_000,
      spentPercent: 45,
      proofBackedPercent: 92,
    },
  ],
  totalRestrictedFunds: 1,
  totalRestrictedSpentDollars: 45_000,
  totalRestrictedAwardDollars: 100_000,
  fundBurnSpentPercent: 52,
  fundBurnPeriodPercent: 40,
  verifiedHouseholdsCount: 14,
} as unknown as DisbursementsSurfaceModel;

function wrap(overrides: Partial<DisbursementsDataContextValue> = {}) {
  const value = {
    nonprofitId: 'org-1',
    loading: false,
    error: null,
    model: MODEL,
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

describe('disbursementRequestChartsExpanded', () => {
  it('builds proof-backed-funds gantt and fund-burn area models', () => {
    const funds = renderHook(
      () => useProofBackedFundsExpanded(makeCtx(PROOF_BACKED_FUNDS_CARD.card)),
      { wrapper: wrap() },
    );
    expect(funds.result.current.graph?.kind).toBe('gantt');

    const burn = renderHook(() => useFundBurnExpanded(makeCtx(FUND_BURN_CARD.card)), {
      wrapper: wrap(),
    });
    expect(burn.result.current.graph?.kind).toBe('area');
  });
});
