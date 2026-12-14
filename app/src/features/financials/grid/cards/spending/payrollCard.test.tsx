import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CardFace, type CardSize, type CardSizeClass, type CardSlot } from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';
import type { FinancePeriod } from '../../financePeriod';

vi.mock('../../../tabs/spending/payroll/PayrollSection', () => ({
  default: (props: { nonprofitId?: string | null }) => (
    <p>{`payroll periods for ${props.nonprofitId ?? 'none'}`}</p>
  ),
}));

vi.mock('../../../tabs/spending/RentFacilitiesSection', () => ({
  default: (props: { nonprofitId?: string | null }) => (
    <p>{`recurring overhead for ${props.nonprofitId ?? 'none'}`}</p>
  ),
}));

import { buildPayrollFace, payrollCard } from './payrollCard';

const retry = vi.fn();
const renderTab = vi.fn((tab: string, pill?: string | null) => `body for ${tab} ${pill}`);

const LATE_OCTOBER = { period_start: '2026-10-16', period_end: '2026-10-31' };
const EARLY_OCTOBER = { period_start: '2026-10-01', period_end: '2026-10-15' };
const FULL_YEAR = { period_start: '2026-01-01', period_end: '2026-12-31' };
const row = (period: object, fn: string, pct: number, gross: number, over = {}) => ({
  ...period,
  function_type: fn,
  allocation_pct: pct,
  gross_amount: gross,
  program_id: fn === 'program' ? 'p1' : null,
  ...over,
});

const ROWS = [
  row(LATE_OCTOBER, 'program', 70, 21840),
  row(LATE_OCTOBER, 'management', 30, 9360),
  row(EARLY_OCTOBER, 'program', 100, 30000),
  row(LATE_OCTOBER, 'program', 100, 99999, { deleted_at: '2026-11-02' }),
];

function fixture(
  rows: unknown[] = ROWS,
  status = 'ready',
  period?: FinancePeriod,
): FinanceCardData {
  return {
    nonprofitId: 'org-1',
    period,
    payrollAllocations: { status, rows, retry },
    renderTab,
  } as unknown as FinanceCardData;
}

const wrap = (data: FinanceCardData) => ({
  wrapper: ({ children }: { children: ReactNode }) => (
    <FinanceCardDataContext.Provider value={data}>{children}</FinanceCardDataContext.Provider>
  ),
});

const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};

function slotAt(sizeClass: CardSizeClass, visibility: CardSlot['visibility'] = 'full'): CardSlot {
  const size = SIZES[sizeClass];
  return {
    card: payrollCard.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

describe('payrollCard', () => {
  it('is a resizable Payroll card in accounts-and-payroll, using a dossier-split expanded stencil', () => {
    const { card, reads, popup, expanded, Popup } = payrollCard;
    expect(card).toMatchObject({
      key: 'payroll',
      title: 'Payroll',
      group: 'accounts-and-payroll',
      fixed: false,
      minSize: { colSpan: 1, rowSpan: 1 },
      maxSize: { colSpan: 2, rowSpan: 2 },
      defaultSize: { colSpan: 1, rowSpan: 1 },
    });
    expect(popup.source).toBe('Recorded staff pay and program allocations.');
    expect(reads).toEqual(['payrollAllocations']);
    expect(Popup).toBeUndefined();
    expect(expanded).toMatchObject({ kind: 'dossier-split', shape: 'wide' });
    expect(renderTab).not.toHaveBeenCalled();
  });

  it('draws gross pay, functional split detail at wide/large, warning chip, and concise subline', () => {
    const oneByOne = render(
      <CardFace module={payrollCard} slot={slotAt('1x1')} />,
      wrap(fixture()),
    );
    expect(screen.getByText('$31,200')).toBeInTheDocument();
    expect(screen.getByText('Oct 16 to Oct 31 · 70% to 1 program')).toBeInTheDocument();
    expect(screen.queryByText(/next pay date is not recorded/i)).toBeNull();
    oneByOne.unmount();

    const wide = render(<CardFace module={payrollCard} slot={slotAt('wide')} />, wrap(fixture()));
    expect(
      screen.getByText('Oct 16 to Oct 31 · 70% to 1 program · M&G 30% · Fundraising 0%'),
    ).toBeInTheDocument();
    wide.unmount();

    render(<CardFace module={payrollCard} slot={slotAt('1x1')} />, wrap(fixture(ROWS.slice(0, 1))));
    expect(screen.getByText('Split is not 100%')).toBeInTheDocument();
  });

  it('never leaks raw employee_ref when parseEmployeeRef returns displayName: null', () => {
    const rawOnly = [
      row(FULL_YEAR, 'program', 100, 60000, {
        employee_ref: '(Emp #862)',
        program_id: 'p1',
      }),
    ];
    const face = buildPayrollFace(fixture(rawOnly, 'ready', 'month'));
    expect(face.staff).toEqual([{ name: 'Staff', role: '100% program', gross: 5000 }]);
    expect(JSON.stringify(face)).not.toContain('Emp #862');
  });

  it('scales annual staff payroll budgets by month, quarter, and year with concise staff count', () => {
    const annualStaff = [
      row(FULL_YEAR, 'program', 80, 96000, {
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
        program_id: 'p1',
      }),
      row(FULL_YEAR, 'management', 20, 24000, {
        employee_ref: 'Muniz, Brandy (Emp #862 - Executive Director)',
      }),
      row(FULL_YEAR, 'program', 100, 60000, {
        employee_ref: 'Lopez, Mateo (Emp #901 - Case Lead)',
        program_id: 'p2',
      }),
    ];

    expect(buildPayrollFace(fixture(annualStaff, 'ready', 'month'))).toMatchObject({
      gross: 15000,
      unit: 'gross / mo',
      line: '2 staff · 87% to 2 programs',
    });
    expect(buildPayrollFace(fixture(annualStaff, 'ready', 'quarter'))).toMatchObject({
      gross: 45000,
      unit: 'gross / qtr',
    });
    expect(buildPayrollFace(fixture(annualStaff, 'ready', 'year'))).toMatchObject({
      gross: 180000,
      unit: 'gross',
    });
  });

  it('flags a split that is not 100% and handles loading, error, not-connected, empty, and ready states', () => {
    expect(buildPayrollFace(fixture(ROWS.slice(0, 1))).flag).toBe('Split is not 100%');
    const { useCardState } = payrollCard;
    const stateOf = (data: FinanceCardData) => renderHook(useCardState, wrap(data)).result.current;
    expect(stateOf(fixture([], 'idle'))).toEqual({ status: 'loading' });
    const failed = stateOf(fixture([], 'error'));
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    const unlinked = {
      ...fixture([]),
      connected: { stripe: false, plaid: false, quickbooks: false, donorPlatform: false },
    } as unknown as FinanceCardData;
    expect(stateOf(unlinked)).toEqual({
      status: 'not-connected',
      source: 'your bank and books',
    });
    const message = 'No pay periods are recorded yet.';
    expect(stateOf(fixture([ROWS[3]]))).toMatchObject({
      status: 'empty',
      message,
      action: { label: 'Add a pay period' },
    });
    expect(stateOf(fixture())).toEqual({ status: 'ready' });
  });
});
