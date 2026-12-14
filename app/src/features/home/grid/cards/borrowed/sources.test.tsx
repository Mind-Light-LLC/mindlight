import { render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardModule } from '@features/widgets';

/** Each page barrel's lazy entry, as a stand-in that records what Home hands it. */
const pages = vi.hoisted(() => {
  const module = (key: string) => ({ card: { key } });
  const pass = (props: { children: unknown }) => props.children;
  return {
    runway: module('runway'),
    deadlines: module('deadlines'),
    today: module('today'),
    enrolled: module('enrolled'),
    financeKeys: vi.fn(),
    financeData: vi.fn(pass),
    grantsHost: vi.fn(),
    donorPeople: vi.fn(pass),
    programsData: vi.fn(pass),
    programsCards: [] as unknown[],
  };
});

vi.mock('@features/financials', () => ({
  loadFinanceCards: () =>
    Promise.resolve({
      borrowFinanceCards: pages.financeKeys,
      FinanceBorrowedData: pages.financeData,
    }),
}));
vi.mock('@features/grants', () => ({ GrantsCardsHost: pages.grantsHost }));
vi.mock('@features/donors', () => ({
  loadDonorsTodayCard: () => Promise.resolve(pages.today),
  DonorPeopleProvider: pages.donorPeople,
}));
vi.mock('@features/programs', () => ({
  loadProgramsBorrowedCards: () =>
    Promise.resolve({ cards: pages.programsCards, Data: pages.programsData, useData: vi.fn() }),
}));

import type { BorrowedHost, BorrowedOrg } from './borrowCard';
import { borrowedCards } from './index';
import { PAGE_ENTRIES } from './sources';

const { runway: loadRunway, deadlines: loadDeadlines } = PAGE_ENTRIES;
const { today: loadToday, enrolled: loadEnrolled } = PAGE_ENTRIES;

const ORG: BorrowedOrg = {
  id: 'np-1',
  row: { id: 'np-1', name: 'Harbor Light' },
  donations: [{ id: 'g1', amount: 100 }],
};
const openTab = vi.fn();

/** Draws a loaded host and says which page module it handed to the card. */
function drawn(Host: BorrowedHost) {
  const draw = (module: CardModule): ReactNode => <p>{module.card.key} inside its data</p>;
  render(
    <Host org={ORG} openTab={openTab}>
      {draw}
    </Host>,
  );
}

const lastProps = (fn: { mock: { calls: unknown[][] } }) =>
  fn.mock.calls[fn.mock.calls.length - 1][0];

beforeEach(() => {
  pages.financeKeys.mockReset().mockReturnValue([pages.runway]);
  pages.financeData.mockClear();
  pages.donorPeople.mockClear();
  pages.programsData.mockClear();
  pages.grantsHost
    .mockReset()
    .mockImplementation(({ children }) => children({ deadlines: pages.deadlines }));
  pages.programsCards = [pages.enrolled];
});

describe('the pages Home borrows from', () => {
  it("holds one entry for each borrowed card, under the card's key on its own page", async () => {
    expect(Object.keys(PAGE_ENTRIES)).toEqual(borrowedCards.map((module) => module.card.key));
    for (const module of borrowedCards) {
      const { result } = renderHook(() => module.useCardState());
      await waitFor(() => expect(result.current).toEqual({ status: 'ready' }));
    }
  });

  it('Cash on hand: the Finance card with only its own reads, the workspace row and Home navigation', async () => {
    drawn(await loadRunway());
    expect(screen.getByText('runway inside its data')).toBeInTheDocument();
    expect(pages.financeKeys).toHaveBeenCalledWith(['runway']);
    const props = lastProps(pages.financeData) as Record<string, unknown>;
    expect(props.nonprofit).toBe(ORG.row);
    expect(props.keys).toEqual(['runway']);
    expect(props.setDashboardTab).toBe(openTab);
  });

  it('fails the load, rather than drawing another card, when Finances stops handing it over', async () => {
    pages.financeKeys.mockReturnValue([]);
    await expect(loadRunway()).rejects.toThrow(
      'The Finances page no longer hands over its Cash on hand card.',
    );
  });

  it("Deadlines: the Grants host for the open organization, around Grants' own card", async () => {
    drawn(await loadDeadlines());
    expect(screen.getByText('deadlines inside its data')).toBeInTheDocument();
    expect(lastProps(pages.grantsHost)).toMatchObject({ nonprofitId: 'np-1' });
  });

  it("Today: one donor list read over the workspace's own gift rows, nothing of the Donors page", async () => {
    drawn(await loadToday());
    expect(screen.getByText('today inside its data')).toBeInTheDocument();
    const props = lastProps(pages.donorPeople) as Record<string, unknown>;
    expect(props.nonprofitId).toBe('np-1');
    expect(props.donations).toBe(ORG.donations);
  });

  it('People enrolled: the narrow programs read, and the enrolled card by its key', async () => {
    pages.programsCards = [{ card: { key: 'directory' } }, pages.enrolled];
    drawn(await loadEnrolled());
    expect(screen.getByText('enrolled inside its data')).toBeInTheDocument();
    expect(lastProps(pages.programsData)).toMatchObject({ nonprofitId: 'np-1' });

    pages.programsCards = [];
    await expect(loadEnrolled()).rejects.toThrow(
      'The Programs page no longer hands over its People enrolled card.',
    );
  });
});
