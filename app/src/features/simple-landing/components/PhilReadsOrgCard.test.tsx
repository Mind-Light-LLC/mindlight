import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import { composeOrgAnswer, formatRevenue, readingLabel } from './philOrgAnswer';
import { PhilReadsOrgCard } from './PhilReadsOrgCard';
import { PhilHeroShowcase } from './PhilHeroShowcase';
import { emitHeroSearch, resetHeroSearch } from './heroSearchSignal';

vi.mock('framer-motion', async () => {
  const actual = await vi.importActual<typeof import('framer-motion')>('framer-motion');
  return { ...actual, useReducedMotion: () => true };
});

function row(overrides: Partial<FederatedNonprofit> = {}): FederatedNonprofit {
  return {
    id: 'np_1',
    name: 'Rivertown Youth Collective',
    ein: '471820934',
    city: 'Portland',
    state: 'OR',
    address: '',
    zip: '',
    category: 'Youth Development',
    description: '',
    logo_url: null,
    website_url: null,
    owner_id: null,
    source: 'propublica',
    is_verified: true,
    total_revenue: 1_240_000,
    ntee_code: 'O50',
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  resetHeroSearch();
});

describe('composeOrgAnswer', () => {
  it('uses every present field', () => {
    expect(composeOrgAnswer(row())).toBe(
      'Rivertown Youth Collective is based in Portland, OR and listed under Youth Development (NTEE O50). ' +
        'Its EIN is 47-1820934. Its public filings show about $1.2M in total revenue. ' +
        'Want me to set up your workspace from this?',
    );
  });

  it('drops the revenue clause when revenue is missing or zero', () => {
    for (const total_revenue of [null, 0, Number.NaN]) {
      const answer = composeOrgAnswer(row({ total_revenue }));
      expect(answer).not.toMatch(/revenue|\$/);
    }
  });

  it('omits every clause whose field is absent and never invents one', () => {
    const answer = composeOrgAnswer(
      row({ city: '', state: '', category: '', ntee_code: null, ein: null, total_revenue: null }),
    );
    expect(answer).toBe(
      'I found Rivertown Youth Collective in the public record. Want me to set up your workspace from this?',
    );
    expect(answer).not.toMatch(/\d/);
  });

  it('says registration number, not EIN, off the US registers', () => {
    const answer = composeOrgAnswer(row({ source: 'mindlight', ein: 'CH-12345' }));
    expect(answer).toContain('Its registration number is CH-12345.');
    expect(answer).not.toContain('EIN is');
  });

  it('offers a join when the org already has a workspace', () => {
    expect(composeOrgAnswer(row({ source: 'mindlight', owner_id: 'u1' }))).toContain(
      'It already has a Mindlight workspace.',
    );
  });

  it('never uses an em dash', () => {
    expect(composeOrgAnswer(row())).not.toContain(String.fromCharCode(0x2014));
  });

  it('formats revenue exactly under a thousand and approximately above', () => {
    expect(formatRevenue(850)).toBe('$850');
    expect(formatRevenue(52_300)).toBe('about $52.3K');
  });

  it('names the register the row came from', () => {
    expect(readingLabel(row({ source: 'irs' }))).toBe('reading the IRS register');
    expect(readingLabel(row({ source: 'wikidata' }))).toBe('reading global public records');
    expect(readingLabel(row({ source: 'ror' }))).toBe('reading global public records');
  });

  it('includes human-readable country context and registration number for non-US orgs', () => {
    const answer = composeOrgAnswer(
      row({
        name: 'Oxfam GB',
        source: 'wikidata',
        ein: '202918',
        city: 'Oxford',
        state: '',
        country: 'GB',
        category: '',
        ntee_code: null,
        total_revenue: null,
      }),
    );
    expect(answer).toBe(
      'Oxfam GB is based in Oxford, United Kingdom. Its registration number is 202918. Want me to set up your workspace from this?',
    );
  });
});

describe('PhilReadsOrgCard', () => {
  it('asks about the org and shows the finished answer under reduced motion', () => {
    render(
      <PhilReadsOrgCard
        search={{ status: 'found', org: row({ total_revenue: null }), picked: false }}
      />,
    );
    expect(screen.getByText('Tell me about Rivertown Youth Collective')).toBeTruthy();
    expect(screen.getByText('reading ProPublica filings')).toBeTruthy();
    const answer = screen.getByTestId('phil-org-answer').textContent ?? '';
    expect(answer).toContain('Its EIN is 47-1820934.');
    expect(answer).not.toContain('revenue');
  });

  it('shows the searching state before a result arrives', () => {
    render(<PhilReadsOrgCard search={{ status: 'searching', query: 'rivert' }} />);
    expect(screen.getByText(/searching public records/)).toBeTruthy();
    expect(screen.queryByTestId('phil-org-answer')).toBeNull();
  });
});

describe('PhilHeroShowcase reacts to the search signal', () => {
  it('swaps the scripted loop for the org read, and back when cleared', () => {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    render(<PhilHeroShowcase placement="inline" />);
    expect(screen.queryByTestId('phil-org-answer')).toBeNull();
    const source = Symbol('picker');
    act(() => emitHeroSearch({ status: 'found', org: row(), picked: false }, source));
    expect(screen.getByTestId('phil-org-answer')).toBeTruthy();
    act(() => resetHeroSearch());
    expect(screen.queryByTestId('phil-org-answer')).toBeNull();
  });
});
