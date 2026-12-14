import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { campaignsPageFixture } from '../data/campaignsPageData';
import { SIGN_OFF_MISSING, caseFace, caseFigureModel } from './caseFace';

const FULL_VIEW: StencilView = {
  size: { colSpan: 1, rowSpan: 1 },
  sizeClass: '1x1',
  visibility: 'full',
};
const SUMMARY_VIEW: StencilView = { ...FULL_VIEW, visibility: 'summary' };

const page = campaignsPageFixture();
const [winter, stage] = page.campaigns;
const savedAt = (value: string | null) =>
  caseFace(
    campaignsPageFixture({ campaign: { ...stage, document: { words: 1, savedAt: value } } }),
  );

describe('caseFace', () => {
  it('shows the saved draft, with no draft number and nobody invented as waiting', () => {
    expect(caseFace(page)).toEqual({
      state: 'ready',
      campaignId: 'camp-stage',
      name: 'Stage Door',
      title: 'Draft',
      words: 1840,
      wordsLine: '1,840 words',
      savedLine: 'Saved Nov 10, 2026.',
      waitingOn: null,
      waitingLine: SIGN_OFF_MISSING,
    });
  });

  it('gives no saved date when the record holds none it can read', () => {
    expect(savedAt(null)).toMatchObject({ savedLine: null, wordsLine: '1 word' });
    expect(savedAt('not a date')).toMatchObject({ savedLine: null });
    // Late in the day in California is still the same day for every reader.
    expect(savedAt('2026-11-10T23:30:00Z')).toMatchObject({ savedLine: 'Saved Nov 10, 2026.' });
  });

  it('says so when no case document has been started, or there is no campaign', () => {
    const sentence = 'No case document started for Winter Appeal yet.';
    expect(caseFace(campaignsPageFixture({ campaign: winter }))).toEqual({
      state: 'empty',
      sentence,
    });
    expect(caseFace(campaignsPageFixture({ campaigns: [] })).state).toBe('empty');
  });
});

describe('caseFigureModel', () => {
  it('maps ready, zero-word, no-saved-date, summary, and non-ready states to FigureModel', () => {
    expect(caseFigureModel(caseFace(page), FULL_VIEW)).toEqual({
      value: { display: '1,840', unit: 'words', zero: false },
      status: { label: 'Draft', tone: 'quiet' },
      line: `Saved Nov 10, 2026. ${SIGN_OFF_MISSING}`,
      action: { label: 'Write case' },
    });

    expect(caseFigureModel(caseFace(page), SUMMARY_VIEW)).toEqual({
      value: { display: '1,840', unit: 'words', zero: false },
      status: { label: 'Draft', tone: 'quiet' },
      line: 'Saved Nov 10, 2026. Totals only.',
      action: { label: 'Write case' },
    });

    const zeroWords = caseFace(
      campaignsPageFixture({ campaign: { ...stage, document: { words: 0, savedAt: null } } }),
    );
    expect(caseFigureModel(zeroWords, FULL_VIEW)).toEqual({
      value: { display: '0', unit: 'words', zero: true },
      status: { label: 'Draft', tone: 'quiet' },
      line: SIGN_OFF_MISSING,
      action: { label: 'Write case' },
    });
    expect(caseFigureModel(zeroWords, SUMMARY_VIEW).line).toBe('Totals only.');

    expect(
      caseFigureModel(caseFace(campaignsPageFixture({ campaign: winter })), FULL_VIEW),
    ).toEqual({
      value: { display: '0', unit: 'words', zero: true },
      status: { label: 'Draft', tone: 'quiet' },
      line: SIGN_OFF_MISSING,
      action: { label: 'Write case' },
    });
  });
});
