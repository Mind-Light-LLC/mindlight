import { describe, it, expect } from 'vitest';
import { deriveProgramHealth, fmtUsd, type ProgramFinancials } from './programFinancialHealth';

const base: ProgramFinancials = { moneyIn: null, spend: null, budget: null, coverage: null };

describe('deriveProgramHealth', () => {
  it('is good when spend is comfortably under budget', () => {
    expect(deriveProgramHealth({ ...base, budget: 100000, spend: 61800 })).toBe('good');
  });

  it('is watch when spend is at/above 85% of budget', () => {
    expect(deriveProgramHealth({ ...base, budget: 100000, spend: 86000 })).toBe('watch');
    expect(deriveProgramHealth({ ...base, budget: 100000, spend: 85000 })).toBe('watch');
  });

  it('is risk when spend exceeds budget', () => {
    expect(deriveProgramHealth({ ...base, budget: 35000, spend: 39400 })).toBe('risk');
  });

  it('is unknown when budget or spend is missing (no misleading default)', () => {
    expect(deriveProgramHealth({ ...base, budget: 100000, spend: null })).toBe('unknown');
    expect(deriveProgramHealth({ ...base, budget: null, spend: 5000 })).toBe('unknown');
    expect(deriveProgramHealth(base)).toBe('unknown');
  });

  it('treats a zero/negative budget as no budget (unknown, not divide-by-zero)', () => {
    expect(deriveProgramHealth({ ...base, budget: 0, spend: 100 })).toBe('unknown');
  });

  it('does not gate on moneyIn or coverage in v1', () => {
    // moneyIn far below spend but budget healthy → still good (money-in rule is P2).
    expect(deriveProgramHealth({ moneyIn: 0, spend: 61800, budget: 100000, coverage: 10 })).toBe(
      'good',
    );
  });
});

describe('fmtUsd', () => {
  it('formats magnitudes compactly', () => {
    expect(fmtUsd(1_400_000)).toBe('$1.4M');
    expect(fmtUsd(84200)).toBe('$84k');
    expect(fmtUsd(512)).toBe('$512');
  });
  it('renders a dash for missing values', () => {
    expect(fmtUsd(null)).toBe('—');
    expect(fmtUsd(undefined)).toBe('—');
    expect(fmtUsd(Number.NaN)).toBe('—');
  });
  it('shows a minus sign for negative net', () => {
    expect(fmtUsd(-11800)).toBe('−$12k');
  });
});
