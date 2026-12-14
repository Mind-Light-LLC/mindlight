import { describe, expect, it } from 'vitest';
import { CAMPAIGNS_CARD_KEYS, cardForTabId } from './deepLinks';

describe('cardForTabId', () => {
  it.each([
    ['overview', 'raised'],
    ['case-builder', 'case'],
    ['quiet-phase', 'quiet-phase'],
    ['timeline', 'timeline'],
  ])('opens %s in the %s card, bare or as the dashboard writes it', (tab, card) => {
    expect(cardForTabId(tab)).toBe(card);
    expect(cardForTabId(`campaigns:${tab}`)).toBe(card);
    expect(cardForTabId(` campaigns : ${tab} `)).toBe(card);
    expect(CAMPAIGNS_CARD_KEYS).toContain(card);
  });

  it('reads only the first segment after campaigns:, as the sub-tab model does', () => {
    expect(cardForTabId('campaigns:timeline:phase')).toBe('timeline');
  });

  it.each([
    null,
    undefined,
    '',
    'campaigns',
    'campaigns:',
    'Timeline',
    'gift-range',
    'constructor',
    'timeline:phase',
    'programs:timeline',
    'donors:overview',
  ])('opens the page itself for %s', (tab) => {
    expect(cardForTabId(tab)).toBeNull();
  });
});
