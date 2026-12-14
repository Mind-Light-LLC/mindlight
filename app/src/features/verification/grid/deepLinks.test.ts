import { describe, expect, it } from 'vitest';
import { cardForTabId, complianceDeepLink } from './deepLinks';

const VERIFICATION_KNOWN_TABS = [
  'verification:filing',
  'verification:restricted-funds',
  'verification:governance',
  'verification:reports',
  'verification:identity',
  'verification:organization',
  'verification:go-live',
  'verification:jurisdiction',
] as const;

describe('complianceDeepLink', () => {
  it.each([
    ['filing', 'obligations'],
    ['restricted-funds', 'obligations'],
    ['governance', 'obligations'],
    ['reports', 'obligations'],
    ['identity', 'verification'],
    ['organization', 'verification'],
    ['go-live', 'go-live'],
    ['jurisdiction', 'where-you-operate'],
  ])('opens %s in the %s card, bare or as the dashboard writes it', (tab, card) => {
    expect(complianceDeepLink(tab)).toEqual({ card, tab });
    expect(cardForTabId(`verification:${tab}`)).toBe(card);
    expect(complianceDeepLink(` verification : ${tab} `)).toEqual({ card, tab });
  });

  it('places every tab the Compliance workspace has today', () => {
    for (const tab of VERIFICATION_KNOWN_TABS) expect(cardForTabId(tab)).not.toBeNull();
  });

  it('reads only the first segment after verification:, as the sub-tab model does', () => {
    expect(complianceDeepLink('verification:governance:policies')?.tab).toBe('governance');
  });

  it.each([
    null,
    undefined,
    '',
    'verification',
    'verification:',
    'Filing',
    'constructor',
    'obligations',
    'filing:governance',
    'programs:filing',
  ])('opens the page itself for %s', (tab) => {
    expect(complianceDeepLink(tab)).toBeNull();
    expect(cardForTabId(tab)).toBeNull();
  });
});
