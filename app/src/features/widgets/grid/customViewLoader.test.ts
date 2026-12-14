import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isDynamicCustomCardKey,
  loadCustomViewRuntime,
  mergeCustomLayout,
  mergeCustomRegistry,
  parseOrgScopeKey,
  resetCustomViewRuntimeLoader,
  stripDraftItems,
} from './customViewLoader';
import { cardRegistry, type CardModule } from './cardModule';
import { cardSize, defineCard } from './cardSizes';
import { BarChart3 } from 'lucide-react';
import type { CardLayout } from './gridTypes';

const staticCard: CardModule = {
  card: defineCard({
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    size: 'fixed',
  }),
  icon: BarChart3,
  popup: { size: 'lg' },
  useCardState: () => ({ status: 'ready' }),
  stencil: { kind: 'figure', useModel: () => ({ value: { display: '0' }, line: '' }) },
  expanded: {
    kind: 'dossier-split',
    useModel: () => ({
      listTitle: 'Runway',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: '',
    }),
  },
};

describe('parseOrgScopeKey', () => {
  it('extracts nonprofit slug or UUID and optional custom page UUID while rejecting short test keys', () => {
    expect(parseOrgScopeKey('org-a')).toBeNull();
    expect(parseOrgScopeKey('preview')).toBeNull();
    expect(parseOrgScopeKey('default')).toBeNull();
    expect(parseOrgScopeKey('')).toBeNull();
    expect(parseOrgScopeKey('pacific-harbor-community-trust')).toEqual({
      nonprofitId: 'pacific-harbor-community-trust',
      pageId: null,
    });
    expect(parseOrgScopeKey('harbor-civic-arts-youth')).toEqual({
      nonprofitId: 'harbor-civic-arts-youth',
      pageId: null,
    });
    expect(
      parseOrgScopeKey('pacific-harbor-community-trust:22222222-2222-4222-8222-222222222222'),
    ).toEqual({
      nonprofitId: 'pacific-harbor-community-trust',
      pageId: '22222222-2222-4222-8222-222222222222',
    });
    expect(parseOrgScopeKey('11111111-1111-4111-8111-111111111111')).toEqual({
      nonprofitId: '11111111-1111-4111-8111-111111111111',
      pageId: null,
    });
    expect(
      parseOrgScopeKey('11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222'),
    ).toEqual({
      nonprofitId: '11111111-1111-4111-8111-111111111111',
      pageId: '22222222-2222-4222-8222-222222222222',
    });
  });
});

describe('custom layout & registry merge helpers', () => {
  const baseRegistry = cardRegistry('finances', [staticCard]);

  it('merges dynamic view and draft cards without mutating static catalog', () => {
    const dynamicMod: CardModule = {
      ...staticCard,
      card: defineCard({
        key: 'view.33333333-3333-4333-8333-333333333333',
        title: 'Grant timeline',
        page: 'finances',
        group: 'grants',
        size: { min: cardSize(1, 1), max: cardSize(4, 2), defaultSize: cardSize(2, 2) },
      }),
    };
    const merged = mergeCustomRegistry(baseRegistry, [
      { key: dynamicMod.card.key, isDraft: false, module: dynamicMod },
    ]);
    expect(merged.catalog.has('runway')).toBe(true);
    expect(merged.catalog.has('view.33333333-3333-4333-8333-333333333333')).toBe(true);
    expect(baseRegistry.catalog.has('view.33333333-3333-4333-8333-333333333333')).toBe(false);
  });

  it('appends unsaved custom/draft cards and strips draft.* keys before persistence', () => {
    const baseLayout: CardLayout = [
      { key: 'runway', order: 0, colSpan: 1, rowSpan: 1, removed: false },
    ];
    const draftMod: CardModule = {
      ...staticCard,
      card: defineCard({
        key: 'draft.phil-1',
        title: 'Drafting card',
        page: 'finances',
        group: 'grants',
        size: { min: cardSize(1, 1), max: cardSize(4, 2), defaultSize: cardSize(2, 1) },
      }),
    };
    const nextLayout = mergeCustomLayout(baseLayout, [
      { key: 'draft.phil-1', isDraft: true, module: draftMod },
    ]);
    expect(nextLayout.map((i) => i.key)).toEqual(['runway', 'draft.phil-1']);
    expect(stripDraftItems(nextLayout).map((i) => i.key)).toEqual(['runway']);
    expect(isDynamicCustomCardKey('draft.phil-1')).toBe(true);
    expect(isDynamicCustomCardKey('view.abc')).toBe(true);
    expect(isDynamicCustomCardKey('task.abc')).toBe(true);
    expect(isDynamicCustomCardKey('runway')).toBe(false);
  });
});

describe('loadCustomViewRuntime', () => {
  beforeEach(() => {
    resetCustomViewRuntimeLoader();
  });

  it('loads and caches the customViewRuntime factory module', async () => {
    const firstPromise = loadCustomViewRuntime();
    const secondPromise = loadCustomViewRuntime();
    expect(firstPromise).toBe(secondPromise);
    const mod = await firstPromise;
    expect(typeof mod.createCustomViewPageController).toBe('function');
  });
});
