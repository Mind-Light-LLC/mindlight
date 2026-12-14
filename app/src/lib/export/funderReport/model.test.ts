import { describe, expect, it } from 'vitest';
import {
  ACCOUNTING_SOURCE_CLASSES,
  buildFunderReport,
  formatAccountingSourceLabel,
  formatCount,
  formatMoney,
  isFunderOperatingSource,
  type FunderReportInput,
} from './model';

function input(overrides: Partial<FunderReportInput> = {}): FunderReportInput {
  return {
    spendReadStatus: 'complete',
    allocationReadStatus: 'complete',
    spendBasis: 'project-to-date',
    organizationName: 'Clean Water Initiative',
    funderName: 'Example Foundation',
    grantTitle: 'Rural Water Access Program',
    amountAwarded: 250_000,
    periodStart: '2026-01-01',
    periodEnd: '2026-12-31',
    programs: [{ id: 'prog-1', name: 'Rural Water Access' }],
    allocations: [
      { id: 'a1', program_id: 'prog-1', allocated_amount: 250_000, status: 'approved' },
    ],
    outcomes: [
      {
        id: 'o1',
        program_id: 'prog-1',
        metric_name: 'People reached',
        metric_target: 5000,
        metric_achieved: 4278,
        metric_unit: 'residents',
        source_attribution: 'field_proposal:p1',
      },
    ],
    spend: [{ program_id: 'prog-1', amount: 174_200 }],
    asOf: '2026-09-02T00:00:00.000Z',
    ...overrides,
  };
}

function figure(model: ReturnType<typeof buildFunderReport>, key: string) {
  const found = model.figures.find((f) => f.key === key);
  if (!found) throw new Error(`no figure ${key}`);
  return found;
}

describe('formatting', () => {
  it('prints an unknown figure as Not recorded, never as zero', () => {
    expect(formatMoney(null)).toBe('Not recorded');
    expect(formatCount(null)).toBe('Not recorded');
  });

  it('prints a real zero as zero, because zero is a claim', () => {
    expect(formatMoney(0)).toBe('$0');
    expect(formatCount(0)).toBe('0');
  });

  it('refuses NaN rather than printing it', () => {
    expect(formatMoney(Number.NaN)).toBe('Not recorded');
  });
});

describe('buildFunderReport figures', () => {
  it('reports the happy path', () => {
    const model = buildFunderReport(input());
    expect(figure(model, 'awarded').display).toBe('$250,000');
    expect(figure(model, 'allocated').display).toBe('$250,000');
    expect(figure(model, 'spent').display).toBe('$174,200');
    expect(figure(model, 'remaining').display).toBe('$75,800');
    expect(model.blockedLabels).toEqual([]);
  });

  it('keeps empty but unverified spending unknown', () => {
    const model = buildFunderReport(input({ spend: [], spendReadStatus: 'unverified' }));
    const spent = figure(model, 'spent');
    expect(spent.value).toBeNull();
    expect(spent.display).toBe('Not recorded');
    expect(model.blockedLabels).toContain('Spent in reporting period');
  });

  it('does not compute remaining when spending is unknown', () => {
    const model = buildFunderReport(input({ spend: [], spendReadStatus: 'unverified' }));
    expect(figure(model, 'remaining').value).toBeNull();
    expect(model.blockedLabels).toContain('Remaining');
  });

  it('does not compute remaining when the award is unknown', () => {
    const model = buildFunderReport(input({ amountAwarded: null }));
    expect(figure(model, 'remaining').value).toBeNull();
    expect(model.blockedLabels).toContain('Amount awarded');
  });

  it('excludes proposed allocations from what is committed', () => {
    const model = buildFunderReport(
      input({
        allocations: [
          { id: 'a1', program_id: 'prog-1', allocated_amount: 100_000, status: 'approved' },
          { id: 'a2', program_id: 'prog-1', allocated_amount: 900_000, status: 'proposed' },
        ],
      }),
    );
    expect(figure(model, 'allocated').value).toBe(100_000);
  });

  it('reports no approved allocation as not recorded and blocks it', () => {
    const model = buildFunderReport(
      input({
        allocations: [
          { id: 'a2', program_id: 'prog-1', allocated_amount: 900_000, status: 'proposed' },
        ],
      }),
    );
    expect(figure(model, 'allocated').value).toBeNull();
    expect(model.blockedLabels).toContain('Committed to programs');
  });

  it('carries a remedy on every blocking gap so the reader can close it', () => {
    const model = buildFunderReport(input({ spend: [], allocations: [], amountAwarded: null }));
    const blocking = model.figures.flatMap((f) =>
      f.provenance.gaps.filter((g) => g.severity === 'blocking'),
    );
    expect(blocking.length).toBeGreaterThan(0);
    // Remaining is the one derived figure whose remedy is the other two.
    const withRemedy = blocking.filter((g) => typeof g.remedy === 'string');
    expect(withRemedy.length).toBeGreaterThanOrEqual(3);
  });

  it('states the source row count, since zero is the informative value', () => {
    const model = buildFunderReport(input({ allocations: [] }));
    expect(figure(model, 'allocated').provenance.sources[0].rowCount).toBe(0);
  });

  it('keeps the printed display and the provenance displayValue identical', () => {
    const model = buildFunderReport(input({ spend: [], spendReadStatus: 'unverified' }));
    for (const f of model.figures) {
      expect(f.provenance.displayValue).toBe(f.display);
    }
  });
});

describe('buildFunderReport outcomes', () => {
  it('computes percent of target only when both numbers exist', () => {
    const model = buildFunderReport(input());
    expect(model.outcomes[0].percentOfTarget).toBeCloseTo(85.56, 1);
  });

  it('leaves percent null when the target is missing', () => {
    const model = buildFunderReport(
      input({
        outcomes: [
          {
            id: 'o1',
            program_id: 'prog-1',
            metric_name: 'People reached',
            metric_target: null,
            metric_achieved: 4278,
            metric_unit: 'residents',
            source_attribution: 'field_proposal:p1',
          },
        ],
      }),
    );
    expect(model.outcomes[0].percentOfTarget).toBeNull();
    expect(model.outcomes[0].targetDisplay).toBe('Not recorded');
  });

  it('leaves percent null on a zero target rather than dividing by zero', () => {
    const model = buildFunderReport(
      input({
        outcomes: [
          {
            id: 'o1',
            program_id: 'prog-1',
            metric_name: 'People reached',
            metric_target: 0,
            metric_achieved: 10,
            metric_unit: null,
            source_attribution: 'admin_entry',
          },
        ],
      }),
    );
    expect(model.outcomes[0].percentOfTarget).toBeNull();
  });

  it('reports an unmeasured outcome as not recorded rather than zero achieved', () => {
    const model = buildFunderReport(
      input({
        outcomes: [
          {
            id: 'o1',
            program_id: 'prog-1',
            metric_name: 'Installation complete',
            metric_target: null,
            metric_achieved: null,
            metric_unit: null,
            source_attribution: 'field_proposal:p9',
          },
        ],
      }),
    );
    expect(model.outcomes[0].achievedDisplay).toBe('Not recorded');
  });

  it('marks an outcome that came from a field report', () => {
    const model = buildFunderReport(input());
    expect(model.outcomes[0].fromFieldReport).toBe(true);
    expect(model.outcomes[0].attribution).toBe('field_proposal:p1');
  });

  it('does not mark a hand-entered outcome as a field report', () => {
    const model = buildFunderReport(
      input({
        outcomes: [
          {
            id: 'o1',
            program_id: 'prog-1',
            metric_name: 'People reached',
            metric_target: 5000,
            metric_achieved: 4278,
            metric_unit: 'residents',
            source_attribution: 'admin_entry',
          },
        ],
      }),
    );
    expect(model.outcomes[0].fromFieldReport).toBe(false);
  });

  it('resolves the program name and tolerates an unknown program', () => {
    const model = buildFunderReport(input());
    expect(model.outcomes[0].programName).toBe('Rural Water Access');
    const orphan = buildFunderReport(input({ programs: [] }));
    expect(orphan.outcomes[0].programName).toBeNull();
  });
});

describe('buildFunderReport narrative and header', () => {
  it('never invents narrative', () => {
    const model = buildFunderReport(input());
    expect(model.narrative.activities).toBeNull();
    expect(model.narrative.challenges).toBeNull();
  });

  it('carries human narrative through and trims it', () => {
    const model = buildFunderReport(
      input({ narrative: { activities: '  Two installations remain.  ' } }),
    );
    expect(model.narrative.activities).toBe('Two installations remain.');
  });

  it('says when the period or funder is not recorded rather than inventing one', () => {
    const model = buildFunderReport(
      input({ periodStart: null, periodEnd: null, funderName: null, grantTitle: null }),
    );
    expect(model.periodLabel).toBe('Period not recorded');
    expect(model.funderName).toBe('Funder not recorded');
    expect(model.grantTitle).toBe('Grant title not recorded');
  });
});

describe('report scope provenance', () => {
  it('keeps cents in financial displays', () => {
    expect(formatMoney(125.36)).toBe('$125.36');
  });
  it('withholds a remaining balance for period-only spending', () => {
    expect(
      figure(buildFunderReport(input({ spendBasis: 'reporting-period' })), 'remaining').value,
    ).toBeNull();
  });
  it('does not publish a partial subtotal as complete spending', () => {
    expect(
      figure(buildFunderReport(input({ spendReadStatus: 'partial' })), 'spent').value,
    ).toBeNull();
  });
});

describe('accounting source-class provenance', () => {
  it('permits operating sources and forbids tax_filing_990 as an operating source', () => {
    expect(ACCOUNTING_SOURCE_CLASSES).toEqual([
      'audited_financials',
      'ledger_actuals',
      'board_approved_budget',
      'tax_filing_990',
    ]);
    expect(isFunderOperatingSource('audited_financials')).toBe(true);
    expect(isFunderOperatingSource('ledger_actuals')).toBe(true);
    expect(isFunderOperatingSource('board_approved_budget')).toBe(true);
    expect(isFunderOperatingSource('tax_filing_990')).toBe(false);
  });

  it('requires taxYear whenever formatting tax_filing_990 attribution', () => {
    expect(formatAccountingSourceLabel({ sourceClass: 'tax_filing_990', taxYear: 2024 })).toBe(
      'IRS Form 990 tax filing (TY 2024)',
    );
    expect(() => formatAccountingSourceLabel({ sourceClass: 'tax_filing_990' })).toThrow(/taxYear/);
  });

  it('preserves operating report totals when tagged with ledger_actuals or audited_financials', () => {
    const model = buildFunderReport(input({ sourceClass: 'ledger_actuals', taxYear: 2026 }));
    expect(model.blockedLabels).toEqual([]);
    expect(figure(model, 'spent').value).toBe(174_200);
    expect(figure(model, 'spent').sourceClass).toBe('ledger_actuals');
    expect(figure(model, 'spent').provenance.sources[0].label).toBe('Ledger actuals (FY 2026)');
  });

  it('blocks operating grant report figures when input cites tax_filing_990', () => {
    const model = buildFunderReport(input({ sourceClass: 'tax_filing_990', taxYear: 2024 }));
    expect(figure(model, 'awarded').value).toBeNull();
    expect(figure(model, 'allocated').value).toBeNull();
    expect(figure(model, 'spent').value).toBeNull();
    expect(figure(model, 'remaining').value).toBeNull();
    expect(model.blockedLabels).toEqual([
      'Amount awarded',
      'Committed to programs',
      'Spent in reporting period',
      'Remaining',
    ]);
    expect(figure(model, 'spent').provenance.gaps[0].statement).toContain(
      'IRS Form 990 tax filing (TY 2024)',
    );
    expect(model.sourceWarnings?.length).toBeGreaterThan(0);
  });

  it('blocks spent and remaining when an individual spend row cites tax_filing_990 without taxYear', () => {
    const model = buildFunderReport(
      input({
        spend: [{ program_id: 'prog-1', amount: 174_200, sourceClass: 'tax_filing_990' }],
      }),
    );
    expect(figure(model, 'awarded').value).toBe(250_000);
    expect(figure(model, 'allocated').value).toBe(250_000);
    expect(figure(model, 'spent').value).toBeNull();
    expect(figure(model, 'remaining').value).toBeNull();
    expect(model.blockedLabels).toEqual(['Spent in reporting period', 'Remaining']);
    expect(figure(model, 'spent').provenance.gaps[0].statement).toContain('four-digit tax year');
  });
});
