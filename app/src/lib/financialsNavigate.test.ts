import { describe, expect, it } from 'vitest';
import {
  buildFinancialsNavigateTarget,
  normalizeSpendingPill,
  parseFinancialsRoute,
} from './financialsNavigate';

describe('financialsNavigate', () => {
  it('parses Spending › Inbox deep-links', () => {
    expect(parseFinancialsRoute('financials:spending:inbox')).toEqual({
      tab: 'spending',
      spendingPill: 'inbox',
    });
  });

  it('parses Spending › Overhead for payroll', () => {
    expect(parseFinancialsRoute('financials:spending:overhead')).toEqual({
      tab: 'spending',
      spendingPill: 'overhead',
    });
  });

  it('maps legacy attention/rent pills', () => {
    expect(normalizeSpendingPill('attention')).toBe('inbox');
    expect(normalizeSpendingPill('rent')).toBe('overhead');
  });

  it('builds navigate targets for Phil', () => {
    expect(buildFinancialsNavigateTarget('spending', 'inbox')).toBe('financials:spending:inbox');
    expect(buildFinancialsNavigateTarget('tax')).toBe('financials:tax');
  });
});
