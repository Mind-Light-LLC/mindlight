import { describe, expect, it } from 'vitest';
import {
  FIXTURE_EXPECTED_COPY,
  FIXTURE_LOADED,
  FIXTURE_STATUS_VARIANTS,
  FIXTURE_WORKSPACES,
} from './storeSharing.fixtures';
import {
  STORE_SHARING_COPY,
  countWord,
  describeGroupDescription,
  describeGroupTitle,
  describePreviewSub,
  describeProvenance,
  describeWorkspaceRow,
  formatShortUtcDate,
  pluralize,
} from './storeSharingCopy';

describe('storeSharingCopy', () => {
  it('pluralizes singular and plural counts', () => {
    expect(pluralize(1, 'card')).toBe('1 card');
    expect(pluralize(4, 'card')).toBe('4 cards');
    expect(pluralize(0, 'item')).toBe('0 items');
    expect(pluralize(1, 'item')).toBe('1 item');
  });

  it('spells 0 to 9 as words and uses digits at 10 and above', () => {
    expect(countWord(0)).toBe('Zero');
    expect(countWord(1)).toBe('One');
    expect(countWord(3)).toBe('Three');
    expect(countWord(9)).toBe('Nine');
    expect(countWord(10)).toBe('10');
    expect(countWord(24)).toBe('24');
  });

  it('formats ISO dates in UTC so YYYY-MM-DD never shifts to the prior day', () => {
    expect(formatShortUtcDate('2026-11-18')).toBe('Nov 18');
    expect(formatShortUtcDate('2026-12-01')).toBe('Dec 1');
    expect(formatShortUtcDate(null)).toBe('');
  });

  it('matches all expected copy strings from the fixture', () => {
    expect(describeGroupTitle(FIXTURE_LOADED.orgName)).toBe(FIXTURE_EXPECTED_COPY.groupTitle);
    expect(describeGroupDescription(FIXTURE_WORKSPACES.length)).toBe(
      FIXTURE_EXPECTED_COPY.groupDescription,
    );
    expect(describeGroupDescription(1)).toBe(
      'One workspace. It is reviewed by Mind Light before it is listed.',
    );

    expect(describeWorkspaceRow(FIXTURE_WORKSPACES[0])).toBe(FIXTURE_EXPECTED_COPY.listedMeta);
    expect(describeWorkspaceRow(FIXTURE_WORKSPACES[1])).toBe(FIXTURE_EXPECTED_COPY.inReviewMeta);
    expect(describeWorkspaceRow(FIXTURE_WORKSPACES[2])).toBe(FIXTURE_EXPECTED_COPY.draftMeta);

    const submittedMeta = describeWorkspaceRow(FIXTURE_STATUS_VARIANTS.submitted);
    expect(submittedMeta).toBe(
      'Submitted Dec 1 by your team. Waiting for a reviewer. 4 cards, 1 list.',
    );

    const readyDraftMeta = describeWorkspaceRow({
      ...FIXTURE_WORKSPACES[2],
      blockerCount: 0,
    });
    expect(readyDraftMeta).toBe('Not submitted. Ready to review. 1 card, 1 list.');

    const landlordReview = FIXTURE_LOADED.reviews['ws-landlord-outreach'];
    expect(describeProvenance(landlordReview.philCheck)).toBe(FIXTURE_EXPECTED_COPY.provenance);
    expect(describePreviewSub(landlordReview.accentLabel, landlordReview.cards.length, 1)).toBe(
      FIXTURE_EXPECTED_COPY.previewSub,
    );

    const unconfirmedReview = FIXTURE_LOADED.reviews['ws-move-in-supplies'];
    expect(describeProvenance(unconfirmedReview.philCheck)).toBe(
      'Phil checked 1 card, 0 filters and 3 fields on Dec 1. Not confirmed yet.',
    );
  });

  it('contains zero em dashes or en dashes in copy constants', () => {
    for (const value of Object.values(STORE_SHARING_COPY)) {
      expect(value).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
