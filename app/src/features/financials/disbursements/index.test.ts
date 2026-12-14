import { describe, expect, it } from 'vitest';
import {
  DISBURSEMENT_CARD_MODULES,
  DISBURSEMENT_SEEDS,
  DisbursementsCardPage,
  disbursementsRegistry,
} from './index';

describe('financials disbursements barrel', () => {
  it('exports the page component and all 10 registered disbursement card modules on finances page', () => {
    expect(typeof DisbursementsCardPage).toBe('function');
    expect(DISBURSEMENT_CARD_MODULES).toHaveLength(10);
    expect(DISBURSEMENT_SEEDS).toHaveLength(10);
    expect(disbursementsRegistry.page).toBe('finances');
    expect(disbursementsRegistry.modules.size).toBe(10);
  });
});
