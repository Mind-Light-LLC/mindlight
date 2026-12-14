import { describe, expect, it } from 'vitest';
import { createTabToCardResolver, parseColonTabId, type CardDeepLinkTarget } from './deepLinks';

describe('deepLinks shared primitives', () => {
  it('parses bare and prefixed colon tab ids across workspace rules', () => {
    expect(parseColonTabId('ticketing', { workspace: 'events' })).toEqual({
      tab: 'ticketing',
      rest: [],
      segments: ['ticketing'],
      prefixed: false,
    });
    expect(parseColonTabId(' events : auction : lot-7 ', { workspace: 'events' })).toEqual({
      tab: 'auction',
      rest: ['lot-7'],
      segments: ['events', 'auction', 'lot-7'],
      prefixed: true,
    });
    expect(
      parseColonTabId(' Financials : Spending : Rent ', {
        workspace: 'financials',
        caseInsensitive: true,
      }),
    ).toEqual({
      tab: 'spending',
      rest: ['rent'],
      segments: ['financials', 'spending', 'rent'],
      prefixed: true,
    });
    expect(parseColonTabId('events', { workspace: 'events' })).toBeNull();
    expect(parseColonTabId('events:', { workspace: 'events' })).toBeNull();
    expect(parseColonTabId('programs:ticketing', { workspace: 'events' })).toBeNull();
    expect(
      parseColonTabId('waiting', { workspace: 'home', allowBare: false, maxSegments: 2 }),
    ).toBeNull();
    expect(
      parseColonTabId('home:waiting:open', { workspace: 'home', allowBare: false, maxSegments: 2 }),
    ).toBeNull();
  });

  it('supports Map and Record lookups, retired aliases, mapMatch, custom hooks, and prototype safety', () => {
    interface LinkTarget extends CardDeepLinkTarget<'one' | 'two'> {
      tab: string;
      extra?: string;
    }

    const resolveFromMap = createTabToCardResolver<'one' | 'two', LinkTarget>({
      workspace: 'demo',
      tabs: new Map<string, 'one' | 'two' | null>([
        ['root', null],
        ['a', 'one'],
        ['b', 'two'],
      ]),
      aliases: new Map<string, string>([['old-a', 'a']]),
      mapMatch: (card, parsed) => ({ card, tab: parsed.tab }),
      resolveCustom: (parsed) =>
        parsed.tab === 'b' && parsed.rest[0]
          ? { card: 'two', tab: parsed.tab, extra: parsed.rest[0] }
          : undefined,
    });

    const resolveFromRecord = createTabToCardResolver<'one' | 'two'>({
      tabs: { a: 'one', root: null },
      aliases: { retired: 'a' },
    });

    expect(resolveFromMap('root')).toBeNull();
    expect(resolveFromMap('demo:old-a')).toEqual({ card: 'one', tab: 'old-a' });
    expect(resolveFromMap('demo:b:pill')).toEqual({ card: 'two', tab: 'b', extra: 'pill' });
    expect(resolveFromMap('constructor')).toBeNull();

    expect(resolveFromRecord('root')).toBeNull();
    expect(resolveFromRecord('retired')).toBe('one');
    expect(resolveFromRecord('toString')).toBeNull();
    expect(resolveFromRecord('a:extra')).toBeNull();
  });
});
