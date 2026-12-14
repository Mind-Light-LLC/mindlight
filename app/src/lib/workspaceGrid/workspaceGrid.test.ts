import { describe, expect, it, vi } from 'vitest';
import {
  cardStateOf,
  createTabToCardResolver,
  figureLine,
  parseColonTabId,
  plural,
  pluralCount,
  readNotReady,
  type CardDataRead,
  type CardDeepLinkTarget,
  type FaceCount,
  type FaceFigure,
  type FaceModel,
} from './index';

function loadFeatureModule<T>(subpath: string): Promise<T> {
  const moduleId = `/src/features/${subpath}`;
  return import(moduleId) as Promise<T>;
}

describe('workspaceGrid faceModel primitives', () => {
  it('maps loading, failed, and ready reads through readNotReady', () => {
    const loading: CardDataRead = { state: 'loading', error: null };
    const failed: CardDataRead = { state: 'failed', error: 'timeout' };
    const ready: CardDataRead = { state: 'ready', error: null };

    expect(readNotReady(loading, 'Could not load.')).toEqual({ state: 'loading' });
    expect(readNotReady(failed, 'Could not load.')).toEqual({
      state: 'failed',
      sentence: 'Could not load.',
    });
    expect(readNotReady(ready, 'Could not load.')).toBeNull();
  });

  it('converts FaceModel variants into CardState via cardStateOf', () => {
    const retry = vi.fn();
    const onClick = vi.fn();
    const readyFace: FaceModel<{ figure: FaceFigure }> = {
      state: 'ready',
      figure: { value: 4, unit: 'grants' },
    };
    const hiddenFace: FaceModel<never, { state: 'hidden' }> = { state: 'hidden' };

    expect(cardStateOf({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    expect(cardStateOf({ state: 'failed', sentence: 'Failed.' }, retry)).toEqual({
      status: 'error',
      retry,
    });
    expect(cardStateOf({ state: 'empty', sentence: 'Nothing here.' }, retry)).toEqual({
      status: 'empty',
      message: 'Nothing here.',
    });
    expect(
      cardStateOf({ state: 'empty', sentence: 'Nothing here.' }, retry, {
        emptyAction: { label: 'Create', onClick },
      }),
    ).toEqual({
      status: 'empty',
      message: 'Nothing here.',
      action: { label: 'Create', onClick },
    });
    expect(cardStateOf(hiddenFace, retry, { hiddenMessage: 'Turn on record model.' })).toEqual({
      status: 'empty',
      message: 'Turn on record model.',
    });
    expect(cardStateOf(hiddenFace, retry)).toEqual({ status: 'ready' });
    expect(cardStateOf(readyFace, retry)).toEqual({ status: 'ready' });
  });

  it('formats plural nouns, formatted counts, and ratio figures', () => {
    expect([
      plural(0, 'seat', 'seats'),
      plural(1, 'seat', 'seats'),
      plural(2, 'seat', 'seats'),
    ]).toEqual(['seats', 'seat', 'seats']);
    expect([pluralCount(1, 'gift', 'gifts'), pluralCount(1_250, 'gift', 'gifts')]).toEqual([
      '1 gift',
      '1,250 gifts',
    ]);
    const ratio: FaceCount = { value: 7, of: 11, unit: 'met' };
    expect(figureLine(ratio)).toBe('7 of 11 met');
  });
});

describe('workspaceGrid deepLinks primitives', () => {
  it('parses bare and colon-delimited tab ids with workspace, segment, and case rules', () => {
    expect(parseColonTabId('timeline', { workspace: 'campaigns' })).toEqual({
      tab: 'timeline',
      rest: [],
      segments: ['timeline'],
      prefixed: false,
    });
    expect(parseColonTabId(' campaigns : timeline : phase ', { workspace: 'campaigns' })).toEqual({
      tab: 'timeline',
      rest: ['phase'],
      segments: ['campaigns', 'timeline', 'phase'],
      prefixed: true,
    });
    expect(
      parseColonTabId(' Financials : Spending : Vendors ', {
        workspace: 'financials',
        caseInsensitive: true,
      }),
    ).toEqual({
      tab: 'spending',
      rest: ['vendors'],
      segments: ['financials', 'spending', 'vendors'],
      prefixed: true,
    });

    for (const invalid of [
      null,
      undefined,
      '',
      'campaigns',
      'campaigns:',
      'events:timeline',
      'timeline:phase',
    ]) {
      expect(parseColonTabId(invalid, { workspace: 'campaigns' })).toBeNull();
    }

    expect(
      parseColonTabId('waiting', { workspace: 'home', allowBare: false, maxSegments: 2 }),
    ).toBeNull();
    expect(
      parseColonTabId('home:waiting:open', { workspace: 'home', allowBare: false, maxSegments: 2 }),
    ).toBeNull();
    expect(
      parseColonTabId('home:waiting', { workspace: 'home', allowBare: false, maxSegments: 2 }),
    ).toEqual({
      tab: 'waiting',
      rest: [],
      segments: ['home', 'waiting'],
      prefixed: true,
    });
  });

  it('resolves direct maps, retired aliases, mapMatch transforms, custom hooks, and prototype keys safely', () => {
    interface SampleLink extends CardDeepLinkTarget<'alpha' | 'beta'> {
      tab: string;
      pill?: string;
    }

    const mapSource = new Map<string, 'alpha' | 'beta' | null>([
      ['home', null],
      ['first', 'alpha'],
      ['second', 'beta'],
    ]);

    const resolve = createTabToCardResolver<'alpha' | 'beta', SampleLink>({
      workspace: 'sample',
      tabs: mapSource,
      aliases: {
        legacy: 'first',
      },
      mapMatch: (card, parsed) => ({ card, tab: parsed.tab }),
      resolveCustom: (parsed) =>
        parsed.tab === 'second' && parsed.rest[0]
          ? { card: 'beta', tab: parsed.tab, pill: parsed.rest[0] }
          : undefined,
    });

    expect(resolve('home')).toBeNull();
    expect(resolve('first')).toEqual({ card: 'alpha', tab: 'first' });
    expect(resolve('sample:legacy')).toEqual({ card: 'alpha', tab: 'legacy' });
    expect(resolve('sample:second:custom-pill')).toEqual({
      card: 'beta',
      tab: 'second',
      pill: 'custom-pill',
    });
    expect(resolve('constructor')).toBeNull();
    expect(resolve('toString')).toBeNull();
    expect(resolve('__proto__')).toBeNull();
  });
});

describe('downstream workspace re-export and behavior parity', () => {
  it('preserves shared function references and distinct plural rules across the 5 faceModel modules', async () => {
    type FaceModule = {
      readNotReady: typeof readNotReady;
      plural?: (count: number, one: string, many: string) => string;
      figureLine?: typeof figureLine;
    };
    const [campaignsFace, eventsFace, programsFace, teamFace, verificationFace] = await Promise.all(
      [
        loadFeatureModule<FaceModule>('campaigns/grid/cards/faceModel'),
        loadFeatureModule<FaceModule>('events/grid/cards/faceModel'),
        loadFeatureModule<FaceModule>('programs/grid/cards/faceModel'),
        loadFeatureModule<FaceModule>('team/grid/cards/faceModel'),
        loadFeatureModule<FaceModule>('verification/grid/cards/faceModel'),
      ],
    );

    expect(campaignsFace.readNotReady).toBe(readNotReady);
    expect(eventsFace.readNotReady).toBe(readNotReady);
    expect(programsFace.readNotReady).toBe(readNotReady);
    expect(teamFace.readNotReady).toBe(readNotReady);
    expect(verificationFace.readNotReady).toBe(readNotReady);

    expect(eventsFace.plural).toBe(plural);
    expect(programsFace.plural).toBe(plural);
    expect(teamFace.plural).toBe(plural);
    expect(campaignsFace.plural).toBe(pluralCount);
    expect(verificationFace.figureLine).toBe(figureLine);

    expect(campaignsFace.plural?.(2, 'gift', 'gifts')).toBe('2 gifts');
    expect(eventsFace.plural?.(2, 'seat', 'seats')).toBe('seats');
  });

  it('preserves deep-link behavior across all 8 workspace deepLinks modules', async () => {
    const [
      campaignsLinks,
      donorsLinks,
      eventsLinks,
      financialsLinks,
      homeLinks,
      programsLinks,
      teamLinks,
      verificationLinks,
    ] = await Promise.all([
      loadFeatureModule<{ cardForTabId: (id: string | null | undefined) => string | null }>(
        'campaigns/grid/deepLinks',
      ),
      loadFeatureModule<{ donorsDeepLink: (subTab: string) => unknown }>('donors/grid/deepLinks'),
      loadFeatureModule<{ cardForTabId: (id: string | null | undefined) => string | null }>(
        'events/grid/deepLinks',
      ),
      loadFeatureModule<{
        financeCardForTab: (tab: string | null | undefined, pill?: string | null) => string | null;
        financeCardForRoute: (route: string | null | undefined) => string | null;
      }>('financials/grid/deepLinks'),
      loadFeatureModule<{ homeCardForTabId: (id: string | null | undefined) => unknown }>(
        'home/grid/deepLinks',
      ),
      loadFeatureModule<{ cardForTabId: (id: string | null | undefined) => string | null }>(
        'programs/grid/deepLinks',
      ),
      loadFeatureModule<{ cardForTabId: (id: string | null | undefined) => string | null }>(
        'team/grid/deepLinks',
      ),
      loadFeatureModule<{
        complianceDeepLink: (id: string | null | undefined) => unknown;
        cardForTabId: (id: string | null | undefined) => string | null;
      }>('verification/grid/deepLinks'),
    ]);

    expect(campaignsLinks.cardForTabId('campaigns:case-builder')).toBe('case');
    expect(campaignsLinks.cardForTabId('Timeline')).toBeNull();

    expect(donorsLinks.donorsDeepLink('today')).toBeNull();
    expect(donorsLinks.donorsDeepLink('mailers')).toEqual({
      card: 'outreach',
      outreachState: 'drafts',
    });
    expect(donorsLinks.donorsDeepLink('activity')).toEqual({
      card: 'outreach',
      outreachState: 'waiting',
    });

    expect(eventsLinks.cardForTabId('events:overview')).toBe('next');
    expect(eventsLinks.cardForTabId('Overview')).toBeNull();

    expect(financialsLinks.financeCardForTab(' Spending ', ' VENDORS ')).toBe('bills');
    expect(financialsLinks.financeCardForRoute('financials:spending:rent')).toBe('payroll');

    expect(homeLinks.homeCardForTabId('home:waiting')).toEqual({ card: 'waiting' });
    expect(homeLinks.homeCardForTabId('waiting')).toBeNull();

    expect(programsLinks.cardForTabId('programs:case-builder')).toBe('campaigns.case-builder');
    expect(programsLinks.cardForTabId('campaigns')).toBe('campaigns');

    expect(teamLinks.cardForTabId('team:vol-people')).toBe('volunteers');
    expect(teamLinks.cardForTabId('team')).toBeNull();

    expect(verificationLinks.complianceDeepLink('verification:governance:policies')).toEqual({
      card: 'obligations',
      tab: 'governance',
    });
    expect(verificationLinks.cardForTabId('jurisdiction')).toBe('where-you-operate');
  });
});
