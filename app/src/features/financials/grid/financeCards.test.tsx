import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { CardLayoutStore } from '@features/widgets';
import type { FinanceCardDataProviderProps } from './financeCardData';

const provider = vi.hoisted(() => ({ props: null as FinanceCardDataProviderProps | null }));
vi.mock('./financeCardData', () => ({
  FinanceCardDataProvider: (props: FinanceCardDataProviderProps) => {
    provider.props = props;
    return <div data-testid="finance-data">{props.children}</div>;
  },
  useFinanceCardData: () => {
    throw new Error('not read here');
  },
}));

import {
  FINANCE_CARDS,
  FINANCE_SEEDS,
  FINANCE_SEED_KEYS,
  FinanceBorrowedData,
  borrowFinanceCards,
  financeReads,
  financeRegistry,
  watchPlacedCards,
} from './financeCards';

const row = (key: string, removed = false) => ({
  key,
  order: 0,
  colSpan: null,
  rowSpan: null,
  removed,
});

describe('financeCards', () => {
  it("holds the page's own two cards under their bare keys, ahead of the card groups", () => {
    expect(FINANCE_CARDS.slice(0, 2).map((module) => module.card.key)).toEqual([
      'runway',
      'waiting',
    ]);
    expect(financeRegistry.page).toBe('finances');
    expect(financeRegistry.modules.get('runway')?.card.title).toBe('Cash on hand');
    expect(financeRegistry.catalog.get('waiting')?.fixed).toBe(true);
    // Every card the registry holds is a card pages.md lists for Finances.
    for (const module of FINANCE_CARDS) expect(module.card.page).toBe('finances');
  });

  it('seeds the 11 operator cards (including books-cpa) while keeping gallery cards in the registry', () => {
    expect(FINANCE_SEEDS).toEqual([
      'runway',
      'waiting',
      'income',
      'spending',
      'bills',
      'funds',
      'budgets',
      'payroll',
      'recurring-expenses',
      'allocation-bases',
      'books-cpa',
    ]);
    expect(FINANCE_SEED_KEYS).toHaveLength(11);
    expect(financeReads(FINANCE_SEED_KEYS)).toEqual(
      expect.arrayContaining([
        'invoices',
        'payrollAllocations',
        'programBudgets',
        'recurringExpenses',
      ]),
    );
    if (financeRegistry.modules.has('allocation-bases')) {
      expect(financeReads(FINANCE_SEED_KEYS)).toContain('costAllocationBases');
    }
    for (const galleryKey of [
      'up-next',
      'money-flow',
      'payroll',
      'requests',
      'payouts',
      'pledges',
    ]) {
      expect(financeRegistry.modules.has(galleryKey)).toBe(true);
    }
    expect(FINANCE_CARDS.at(-1)?.card.key).toBe('up-next');
  });

  it('switches on only the reads the named cards declare, and nothing for a stranger', () => {
    expect(financeReads(['waiting', null, undefined, 'no-such-card'])).toEqual([]);
    expect(financeReads(['runway'])).toEqual(['programBudgets', 'recurringExpenses']);
  });

  it('tells the page which cards are placed from what the store loads and saves', async () => {
    const onPlaced = vi.fn();
    const inner: CardLayoutStore = {
      load: vi.fn(async () => [row('waiting'), row('runway', true)]),
      save: vi.fn(async () => undefined),
      subscribe: vi.fn(() => () => {}),
    };
    const store = watchPlacedCards(inner, onPlaced);
    const scope = { orgKey: 'org-1', page: 'finances' as const };
    await expect(store.load(scope)).resolves.toHaveLength(2);
    expect(onPlaced).toHaveBeenLastCalledWith(['waiting']);
    await store.save(scope, [row('runway'), row('waiting')]);
    expect(inner.save).toHaveBeenCalledWith(scope, [row('runway'), row('waiting')]);
    expect(onPlaced).toHaveBeenLastCalledWith(['runway', 'waiting']);

    // No rows: nobody has arranged the page, so the default layout is what is placed.
    const empty = watchPlacedCards({ ...inner, load: async () => [] }, onPlaced);
    await empty.load(scope);
    expect(onPlaced).toHaveBeenLastCalledWith(null);
  });

  it('lends a card by bare key through the registry and leaves out one that has not landed', () => {
    const borrowed = borrowFinanceCards(['runway', 'budgets', 'runway']);
    expect(borrowed.map((module) => module.card.key)).toEqual(
      financeRegistry.modules.has('budgets')
        ? ['runway', 'budgets', 'runway']
        : ['runway', 'runway'],
    );
    expect(borrowed[0]).toBe(financeRegistry.modules.get('runway'));
  });

  it('mounts the data a borrowed card reads, switching on only its own reads', () => {
    const setDashboardTab = vi.fn();
    const Child = (): ReactNode => <p>home grid</p>;
    render(
      <FinanceBorrowedData
        nonprofit={{ id: 'org-1' }}
        keys={['runway']}
        setDashboardTab={setDashboardTab}
      >
        <Child />
      </FinanceBorrowedData>,
    );
    expect(screen.getByText('home grid')).toBeInTheDocument();
    expect(provider.props).toMatchObject({
      nonprofit: { id: 'org-1' },
      reads: financeReads(['runway']),
      setDashboardTab,
    });
  });
});
