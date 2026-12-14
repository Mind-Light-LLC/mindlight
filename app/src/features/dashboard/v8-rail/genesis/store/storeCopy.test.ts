import { describe, expect, it } from 'vitest';
import { STORE_COPY } from './storeCopy';
import { STORE_BOARD_EXPECTED_COPY } from './storePackFixtures';

describe('STORE_COPY', () => {
  it('matches board copy expectations', () => {
    expect(STORE_COPY.intro).toBe(STORE_BOARD_EXPECTED_COPY.intro);
    expect(STORE_COPY.groupMindLight).toBe(STORE_BOARD_EXPECTED_COPY.groupMindLight);
    expect(STORE_COPY.groupShared).toBe(STORE_BOARD_EXPECTED_COPY.groupShared);
    expect(STORE_COPY.searchLabel).toBe(STORE_BOARD_EXPECTED_COPY.searchLabel);
    expect(STORE_COPY.byOrg('Northgate Youth Partners')).toBe(STORE_BOARD_EXPECTED_COPY.rowAuthor);
    expect(STORE_COPY.structureOnlyNonprofit('Northgate', 'Students')).toBe(
      STORE_BOARD_EXPECTED_COPY.structureOnly,
    );
    expect(STORE_COPY.structureOnlyNonprofit('Northgate', null)).toBe(
      'Structure only. No names, notes, or numbers from Northgate are shared.',
    );
    expect(STORE_COPY.previewCards).toBe(STORE_BOARD_EXPECTED_COPY.previewCards);
    expect(STORE_COPY.useThisWorkspace).toBe(STORE_BOARD_EXPECTED_COPY.useThis);
  });

  it('contains no em dashes, en dashes, undefined, or null strings', () => {
    const samples: string[] = [
      STORE_COPY.intro,
      STORE_COPY.searchLabel,
      STORE_COPY.groupMindLight,
      STORE_COPY.groupShared,
      STORE_COPY.byOrg('Org'),
      STORE_COPY.rowVerified,
      STORE_COPY.rowReviewed,
      STORE_COPY.rowUsedBy(3),
      STORE_COPY.previewMadeByMindLight,
      STORE_COPY.previewSharedBy('Org', 'Oakland, CA'),
      STORE_COPY.previewVerified,
      STORE_COPY.whatYouGet,
      STORE_COPY.listsHeading,
      STORE_COPY.newListChip,
      STORE_COPY.yourRecordChip('People'),
      STORE_COPY.structureOnlyMindLight,
      STORE_COPY.structureOnlyNonprofit('Org', 'Students'),
      STORE_COPY.previewCards,
      STORE_COPY.useThisWorkspace,
      STORE_COPY.loadingLabel,
      STORE_COPY.noSearchMatch('abc'),
      STORE_COPY.clearSearch,
      STORE_COPY.sharedEmpty,
      STORE_COPY.paneError,
      STORE_COPY.sharedError,
      STORE_COPY.retry,
      STORE_COPY.truncated,
      STORE_COPY.nothingSelected,
      STORE_COPY.restrictedTitle,
      STORE_COPY.restrictedBody,
      STORE_COPY.cannotBuild('Pack', 'lists'),
      STORE_COPY.srResultsCount(0),
      STORE_COPY.srResultsCount(1),
      STORE_COPY.srResultsCount(5),
      STORE_COPY.srShowingPack('Pack'),
      STORE_COPY.previewAriaLabel('Pack'),
    ];

    for (const text of samples) {
      expect(text).not.toMatch(/[\u2013\u2014]/);
      expect(text).not.toContain('undefined');
      expect(text).not.toContain('null');
    }
  });
});
