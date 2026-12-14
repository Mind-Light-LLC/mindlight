import { describe, expect, it } from 'vitest';
import { cardForTabId } from './deepLinks';

describe('cardForTabId', () => {
  it.each([
    ['directory', 'directory'],
    ['templates', 'templates'],
    ['enrolled', 'enrolled'],
    ['import', 'intake'],
    ['portfolio', 'portfolio'],
    ['people', 'people'],
    ['campaigns', 'campaigns'],
    ['overview', 'campaigns'],
    ['case-builder', 'campaigns.case-builder'],
    ['quiet-phase', 'campaigns.quiet-phase'],
    ['timeline', 'campaigns.timeline'],
  ])('opens %s in the %s card, bare or as the dashboard writes it', (tab, card) => {
    expect(cardForTabId(tab)).toBe(card);
    expect(cardForTabId(`programs:${tab}`)).toBe(card);
    expect(cardForTabId(` programs : ${tab} `)).toBe(card);
  });

  it('reads only the first segment after programs:, as the sub-tab model does', () => {
    expect(cardForTabId('programs:enrolled:import')).toBe('enrolled');
  });

  it.each([
    null,
    undefined,
    '',
    'programs',
    'programs:',
    'Directory',
    'outcomes',
    'constructor',
    'enrolled:import',
    'programs:workspace:7c9e6679-7425-40de-944b-e07fc1f90ae7',
    'donors:directory',
    'financials:spending:inbox',
  ])('opens the page itself for %s', (tab) => {
    expect(cardForTabId(tab)).toBeNull();
  });
});
