import type { InstalledViewCard } from '@api/domains/widgets/viewCardsApi';
import { describe, expect, it } from 'vitest';
import { CARD_KEY_PATTERN } from './gridTypes';
import {
  cardPageToTab,
  developingCardDefinition,
  draftCardKey,
  installedCardToRenderDescriptor,
  sanitizeProposalProvenance,
  tabToCardPage,
  viewDescriptorToRenderDescriptor,
  viewDescriptorToSaveDescriptor,
} from './customViewAdapter';
import { cardPageHasSavedTab } from './gridTypes';

const SHA = 'a'.repeat(64);

describe('customViewAdapter', () => {
  it('maps between CardPage and WorkspaceCardTab symmetrically', () => {
    expect(cardPageToTab('finances')).toBe('financials');
    expect(tabToCardPage('financials')).toBe('finances');
    expect(cardPageToTab('grants')).toBe('grants');
    expect(tabToCardPage('grants')).toBe('grants');
  });

  it('gives rooms without a saved table word no saved tab, so they hold no custom views', () => {
    for (const page of [
      'events',
      'campaigns',
      'team',
      'team-chat',
      'cases',
      'verification',
      'auditing',
    ] as const) {
      expect(cardPageHasSavedTab(page)).toBe(false);
      expect(() => cardPageToTab(page)).toThrow(/No saved tab/);
    }
    expect(cardPageHasSavedTab('programs')).toBe(true);
  });

  it('round-trips a ViewDescriptorV1 through SaveCustomViewInput and InstalledViewCard', () => {
    const render = viewDescriptorToRenderDescriptor({
      version: 1,
      kind: 'view',
      title: 'Grant deadlines runway',
      tab: 'grants',
      mark: 'gantt',
      dataset: 'grant_obligations',
      aggregation: 'schedule',
      groupBy: 'status',
      metric: 'due_at',
      window: 'next_90_days',
      span: 'wide',
      detailLevel: 'records',
      filters: [],
      summary: 'Active grant obligations by due date.',
    });

    const save = viewDescriptorToSaveDescriptor(render, 'grants');
    expect(save.units).toBe(4);
    expect(save.spec.dataset).toBe('grants');
    expect(save.spec.viewDataset).toBe('grant_obligations');

    const installed: InstalledViewCard = {
      installId: '11111111-1111-1111-1111-111111111111',
      cardKey: 'view.11111111-1111-1111-1111-111111111111',
      templateId: '22222222-2222-2222-2222-222222222222',
      authorNonprofitId: '33333333-3333-3333-3333-333333333333',
      addedBy: null,
      tab: 'grants',
      pageId: null,
      viewerScope: 'all_allowed',
      shared: false,
      descriptor: save,
      createdAt: '2026-11-15T00:00:00Z',
    };

    expect(installedCardToRenderDescriptor(installed)).toEqual(render);
  });

  it('keeps anthropic/openai provenance and maps other providers to null', () => {
    expect(
      sanitizeProposalProvenance({
        provider: 'anthropic',
        modelId: 'claude-sonnet-4-5',
        promptSha256: SHA,
        proposedAt: '2026-11-15T00:00:00Z',
      }),
    ).toEqual({
      provider: 'anthropic',
      modelId: 'claude-sonnet-4-5',
      promptSha256: SHA,
      proposedAt: '2026-11-15T00:00:00Z',
    });

    expect(
      sanitizeProposalProvenance({
        provider: 'google',
        modelId: 'internal-fast-model',
        promptSha256: SHA,
        proposedAt: '2026-11-15T00:00:00Z',
      }),
    ).toBeNull();

    expect(sanitizeProposalProvenance(null)).toBeNull();
  });

  it('generates CARD_KEY_PATTERN-compliant draft keys and card definitions', () => {
    const key = draftCardKey(3);
    expect(key).toBe('draft.phil-3');
    expect(CARD_KEY_PATTERN.test(key)).toBe(true);
    const card = developingCardDefinition(key, 'donors', 'Donor funnel', 'donor_stewardship');
    expect([card.key, card.page, card.group, card.hasSummaryFace]).toEqual([
      key,
      'donors',
      'donor-detail',
      true,
    ]);
  });
});
