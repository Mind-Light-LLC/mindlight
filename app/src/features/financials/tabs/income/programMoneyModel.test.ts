import { describe, expect, it } from 'vitest';
import { buildProgramMoneyRows, fmtUsdCompact } from './programMoneyModel';
import type { FinancialCompositionRollup } from '../../utils/aggregateFinancialComposition';

const rollup = (byProgram: Array<{ key: string; label: string; amount: number }>) =>
  ({ byProgram }) as unknown as FinancialCompositionRollup;

describe('buildProgramMoneyRows', () => {
  it('joins donation money-in and expense spend on the program label', () => {
    const { rows, unallocated } = buildProgramMoneyRows(
      rollup([
        { key: 'p1', label: 'Youth Mentoring', amount: 48200 },
        { key: 'p2', label: 'Clean Water', amount: 36750 },
      ]),
      [
        { transaction_type: 'expense', amount: 31400, program_area: 'Youth Mentoring' },
        { transaction_type: 'expense', amount: -28900, program_area: 'clean water' },
        { transaction_type: 'donation', amount: 500, program_area: 'Youth Mentoring' },
      ],
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ label: 'Youth Mentoring', moneyInUsd: 48200, spendUsd: 31400 });
    // Label matching is case-insensitive; negative expense amounts read as magnitude.
    expect(rows[1]).toMatchObject({ label: 'Clean Water', moneyInUsd: 36750, spendUsd: 28900 });
    // Income-style transactions never count as spend.
    expect(unallocated.spendUsd).toBe(0);
  });

  it('buckets untagged spend into Unallocated instead of hiding it', () => {
    const { rows, unallocated } = buildProgramMoneyRows(
      rollup([{ key: 'p1', label: 'Food Bank', amount: 1000 }]),
      [
        { transaction_type: 'expense', amount: 400, program_area: '' },
        { transaction_type: 'payroll', amount: 250, program_area: null },
      ],
    );
    expect(rows).toHaveLength(1);
    expect(unallocated.spendUsd).toBe(650);
  });

  it('keeps spend-only programs as their own rows', () => {
    const { rows } = buildProgramMoneyRows(rollup([]), [
      { transaction_type: 'bill', amount: 900, program_area: 'Digital Literacy' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ label: 'Digital Literacy', moneyInUsd: 0, spendUsd: 900 });
  });

  it('folds overflow past the row cap into a labeled "more programs" row', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      key: `p${i}`,
      label: `Program ${i}`,
      amount: 1000 - i,
    }));
    const { rows } = buildProgramMoneyRows(rollup(many), [], 8);
    expect(rows).toHaveLength(9);
    expect(rows[8].label).toBe('2 more programs');
    expect(rows[8].moneyInUsd).toBe(1000 - 8 + (1000 - 9));
  });

  it('never returns a zero max scale', () => {
    const { maxUsd } = buildProgramMoneyRows(undefined, undefined);
    expect(maxUsd).toBeGreaterThan(0);
  });
});

describe('fmtUsdCompact', () => {
  it('formats magnitudes compactly', () => {
    expect(fmtUsdCompact(950)).toBe('$950');
    expect(fmtUsdCompact(48200)).toBe('$48.2K');
    expect(fmtUsdCompact(1_500_000)).toBe('$1.5M');
  });
});
