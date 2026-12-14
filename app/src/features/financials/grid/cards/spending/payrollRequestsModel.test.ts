import { describe, expect, it } from 'vitest';
import {
  buildFunctionalAllocationDraft,
  buildSpendDecisionNoteDraft,
  functionalSplitTotal,
  isVerifiedFunctionalSplit,
} from './payrollRequestsModel';
import { FINANCE_GREEN_HEX } from './spendingWorkbenchesModel';

describe('payrollRequestsModel', () => {
  it('validates 100% functional splits and constructs Payroll and Requests Side Portal payloads', () => {
    expect(functionalSplitTotal({ programPct: 75, adminPct: 15, fundraisingPct: 10 })).toBe(100);
    expect(isVerifiedFunctionalSplit({ programPct: 75, adminPct: 15, fundraisingPct: 10 })).toBe(
      true,
    );
    expect(isVerifiedFunctionalSplit({ programPct: 70, adminPct: 15, fundraisingPct: 10 })).toBe(
      false,
    );

    const payrollDraft = buildFunctionalAllocationDraft(
      { programPct: 80, adminPct: 15, fundraisingPct: 5 },
      32000,
      'Oct 16 to Oct 31',
      'Harbor Aid',
    );
    expect(payrollDraft).toMatchObject({
      artifactKind: 'board-memo',
      domainLabel: 'Finances',
      accentHex: FINANCE_GREEN_HEX,
    });

    const reqDraft = buildSpendDecisionNoteDraft(
      { id: 'r1', status: 'approved', amount: 18500, description: 'Winter coats' },
      'Approved under shelter supply line',
      'Harbor Aid',
    );
    expect(reqDraft).toMatchObject({
      kind: 'stewardship_note',
      domainLabel: 'Finances',
      accentHex: FINANCE_GREEN_HEX,
    });
  });
});
