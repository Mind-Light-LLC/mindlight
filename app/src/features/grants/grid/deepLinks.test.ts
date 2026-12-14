import { describe, expect, it } from 'vitest';
import { cardForTabId } from './deepLinks';

const APP = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

describe('cardForTabId', () => {
  it.each([
    ['applications', 'applications'],
    ['library', 'library'],
    ['playbooks', 'playbooks'],
    ['discover', 'matches'],
    ['approvals', 'approvals'],
    ['audit', 'audit'],
  ])('opens the %s lens in the %s card, bare or under grants:', (lens, card) => {
    const link = { card, applicationId: null, stage: null };
    expect(cardForTabId(lens)).toEqual(link);
    expect(cardForTabId(`grants:${lens}`)).toEqual(link);
    expect(cardForTabId(` grants:${lens} `)).toEqual(link);
  });

  it('opens an application in the draft card, at the stage the link names', () => {
    expect(cardForTabId(`grants:${APP}`)).toEqual({
      card: 'draft',
      applicationId: APP,
      stage: null,
    });
    expect(cardForTabId(`grants:${APP}:review`)).toEqual({
      card: 'draft',
      applicationId: APP,
      stage: 'review',
    });
    expect(cardForTabId(`grants:${APP}:not-a-stage`)).toEqual({
      card: 'draft',
      applicationId: APP,
      stage: null,
    });
  });

  it.each([
    null,
    undefined,
    '',
    'grants',
    'grants:',
    'abc',
    'donors:today',
    'financials:spending:inbox',
    'grants:application:draft',
  ])('opens the page itself for %s', (id) => {
    expect(cardForTabId(id)).toBeNull();
  });
});
