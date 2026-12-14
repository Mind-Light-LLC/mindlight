import { describe, expect, it } from 'vitest';

import { financeCardForRoute, financeCardForTab } from './deepLinks';

describe('financeCardForTab', () => {
  it.each([
    ['income', null, 'income'],
    ['receipts', null, 'income'],
    ['mappings', null, 'income'],
    ['payouts', null, 'payouts'],
    ['funds', null, 'funds'],
    ['spending', null, 'spending'],
    ['spending', 'inbox', 'spending'],
    ['spending', 'vendors', 'bills'],
    ['spending', 'overhead', 'payroll'],
    ['spending', 'requests', 'requests'],
    ['spending', 'recurring', 'recurring-expenses'],
    ['spending', 'bases', 'allocation-bases'],
    ['tax', null, 'tax'],
    ['reports', null, 'board-packet'],
    ['statements', null, 'statements'],
    ['receivables', null, 'pledges'],
  ])('opens %s (pill %s) on the %s card', (tab, pill, card) => {
    expect(financeCardForTab(tab, pill)).toBe(card);
  });

  it('opens the page itself for tabs with no card', () => {
    for (const tab of ['overview', 'goals', 'integrations', '', null, undefined]) {
      expect(financeCardForTab(tab)).toBeNull();
    }
  });

  it('never answers with something an object inherits', () => {
    expect(financeCardForTab('constructor')).toBeNull();
    expect(financeCardForTab('spending', 'toString')).toBe('spending');
  });

  it('reads legacy and odd pills the way the tab view does', () => {
    expect(financeCardForTab('spending', 'attention')).toBe('spending');
    expect(financeCardForTab('spending', 'rent')).toBe('payroll');
    expect(financeCardForTab(' Spending ', ' VENDORS ')).toBe('bills');
    expect(financeCardForTab('spending', 'nonsense')).toBe('spending');
  });
});

describe('financeCardForRoute', () => {
  it.each([
    ['financials:spending:vendors', 'bills'],
    ['financials:spending:rent', 'payroll'],
    ['financials:spending:recurring', 'recurring-expenses'],
    ['financials:spending:bases', 'allocation-bases'],
    ['financials:spending', 'spending'],
    ['financials:reports', 'board-packet'],
    ['financials:receivables', 'pledges'],
    ['income', 'income'],
  ])('opens %s on the %s card', (route, card) => {
    expect(financeCardForRoute(route)).toBe(card);
  });

  it('opens the page for the bare workspace, the overview and unknown ids', () => {
    for (const route of ['financials', 'financials:overview', 'financials:goals', 'financials:x']) {
      expect(financeCardForRoute(route)).toBeNull();
    }
    expect(financeCardForRoute(null)).toBeNull();
  });
});
