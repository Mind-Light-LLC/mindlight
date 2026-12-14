import { Wallet } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { CardState } from './CardFrame';
import { cardRegistry } from './cardModule';
import type { CardModule } from './cardModule';
import { readCardParam, writeCardParam } from './cardSearchParam';
import { cardSize as s, defineCard } from './cardSizes';
import type { CardPage } from './gridTypes';

const ready: CardState = { status: 'ready' };

function module(key: string, page: CardPage, title = key): CardModule {
  const group = page === 'grants' ? 'grants' : 'money-totals';
  return {
    card: defineCard({ key, title, page, group, size: { min: s(1, 1), max: s(2, 2) } }),
    icon: Wallet,
    popup: { size: 'lg' },
    useCardState: () => ready,
    stencil: { kind: 'figure', useModel: () => ({ value: { display: '0' }, line: '' }) },
    expanded: {
      kind: 'dossier-split',
      useModel: () => ({
        listTitle: title,
        items: [],
        selectedId: null,
        detail: null,
        zeroLine: '',
      }),
    },
  };
}

describe('cardRegistry', () => {
  it('keys each module by the key it is saved under on the page, borrowed ones with their page', () => {
    const runway = module('runway', 'finances');
    const deadlines = module('deadlines', 'grants');
    const registry = cardRegistry('finances', [runway, deadlines]);
    expect([...registry.modules.keys()]).toEqual(['runway', 'grants.deadlines']);
    expect(registry.modules.get('grants.deadlines')).toBe(deadlines);
    expect([...registry.catalog.keys()]).toEqual(['runway', 'grants.deadlines']);
    expect(registry.catalog.get('runway')).toBe(runway.card);
    expect(registry.page).toBe('finances');
    // The same module borrowed by another page, under its borrowed key there.
    expect(cardRegistry('home', [runway]).modules.get('finances.runway')).toBe(runway);
  });

  it('keeps the first module for a repeated key, as the catalog keeps its first card', () => {
    const first = module('runway', 'finances', 'Cash on hand');
    const second = module('runway', 'finances', 'Runway');
    const registry = cardRegistry('finances', [first, second]);
    expect(registry.modules.get('runway')).toBe(first);
    expect(registry.catalog.get('runway')?.title).toBe('Cash on hand');
    expect(registry.modules.size).toBe(1);
  });
});

describe('the card search parameter', () => {
  it('reads a card key and nothing that is not one', () => {
    expect(readCardParam('?card=runway')).toBe('runway');
    expect(readCardParam('?tab=spending&card=finances.runway')).toBe('finances.runway');
    expect(readCardParam('?card=%20runway%20')).toBe('runway');
    expect(readCardParam('')).toBeNull();
    expect(readCardParam('?card=')).toBeNull();
    expect(readCardParam('?card=Runway')).toBeNull();
    expect(readCardParam('?card=<script>')).toBeNull();
  });

  it('writes the open card and takes it out again, leaving the other parameters alone', () => {
    expect(writeCardParam('', 'runway')).toBe('?card=runway');
    expect(writeCardParam('?tab=spending', 'runway')).toBe('?tab=spending&card=runway');
    expect(writeCardParam('?tab=spending&card=runway', 'bills')).toBe('?tab=spending&card=bills');
    expect(writeCardParam('?tab=spending&card=runway', null)).toBe('?tab=spending');
    expect(writeCardParam('?card=runway', null)).toBe('');
    // A value that is not a card key is not written; the parameter comes out instead.
    expect(writeCardParam('?card=runway', 'Not a key')).toBe('');
  });
});
