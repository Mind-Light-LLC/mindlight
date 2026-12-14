/**
 * Holds every borrowed copy to the page module it names, through that page's own barrel:
 * the definition (so who may see it is the page's rule), the icon, the pop-up's words and
 * who can act. A page that changes its card fails here until Home's copy follows.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { WORKSPACE_CARD_KEYS } from '@api';
import { loadDonorsTodayCard } from '@features/donors';
import { loadFinanceCards } from '@features/financials';
import { GrantsCardsHost } from '@features/grants';
import { loadProgramsBorrowedCards } from '@features/programs';
import { cardSize, placementKey } from '@features/widgets';
import type { CardModule } from '@features/widgets';

vi.mock('@contexts/WorkspaceContext', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useWorkspace: () => ({ isAdminOrFounder: false }),
}));

import { HOME_SEEDS } from '../../homeCardRegistry';
import { borrowedCards, deadlinesCard, enrolledCard, runwayCard, todayCard } from './index';

/** Grants hands its card over only inside its host; no organization means nothing is read. */
async function grantsDeadlines(): Promise<CardModule | undefined> {
  let handed: CardModule | undefined;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense fallback={null}>
        <GrantsCardsHost nonprofitId="">
          {(cards) => {
            handed = cards.deadlines;
            return null;
          }}
        </GrantsCardsHost>
      </Suspense>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(handed).toBeDefined());
  return handed;
}

const PAGES: [string, CardModule, () => Promise<CardModule | undefined>][] = [
  [
    'finances.runway',
    runwayCard,
    async () => (await loadFinanceCards()).borrowFinanceCards(['runway'])[0],
  ],
  ['grants.deadlines', deadlinesCard, grantsDeadlines],
  ['donors.today', todayCard, loadDonorsTodayCard],
  [
    'programs.enrolled',
    enrolledCard,
    async () => (await loadProgramsBorrowedCards()).cards.find((m) => m.card.key === 'enrolled'),
  ],
];

describe("Home's borrowed cards", () => {
  it.each(PAGES)("%s is its page's own card", async (key, copy, pageCard) => {
    const own = await pageCard();
    if (!own) throw new Error(`${key} is not handed over by its page`);
    expect(copy.card).toEqual(own.card);
    expect(copy.icon).toBe(own.icon);
    expect(copy.popup).toEqual(own.popup);
    for (let tier = 0; tier <= 6; tier += 1) {
      const viewer = { tier, role: null };
      expect(copy.viewOnly?.(viewer) ?? null).toBe(own.viewOnly?.(viewer) ?? null);
    }
    expect(placementKey(copy.card, 'home')).toBe(key);
    expect(WORKSPACE_CARD_KEYS.home).toContain(key);
  });

  it("are listed in pages.md order and placed at 1x1 right after Home's waiting card", () => {
    const keys = PAGES.map(([key]) => key);
    expect(borrowedCards.map((module) => placementKey(module.card, 'home'))).toEqual(keys);
    const one = cardSize(1, 1);
    expect(HOME_SEEDS.slice(0, 5)).toEqual(['waiting', ...keys.map((key) => ({ key, size: one }))]);
  });
});
