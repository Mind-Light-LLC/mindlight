import { describe, expect, it } from 'vitest';
import {
  MIN_CONFIDENCE,
  MIN_MARGIN,
  classifyUpload,
  explainClassification,
  normalizeForMatch,
  scoreDisciplines,
} from './classifyUpload';
import { isCheaplyReadable } from './readCheapText';

/**
 * The classifier's contract, stated as tests, in two halves.
 *
 * The first half is coverage: files whose names say plainly what they are must
 * land in the right drawer without anyone picking it.
 *
 * The second half matters MORE, and is why the thresholds are exported
 * constants rather than inline numbers: a thin or split signal has to land in
 * Unfiled. A file filed under a plausible wrong heading is worse than an unfiled
 * one, because it teaches the user that the drawers cannot be trusted.
 */

const pdf = 'application/pdf';

describe('normalizeForMatch', () => {
  it('drops the extension, lowercases, and singularizes tokens', () => {
    expect(normalizeForMatch('2026 Grant Proposals - Hearst.PDF')).toBe(
      '2026 grant proposal hearst',
    );
  });

  it('leaves words that merely end in s alone', () => {
    expect(normalizeForMatch('Press Release Analysis.docx')).toBe('press release analysis');
  });
});

describe('classifyUpload: files it should place', () => {
  const cases: Array<[string, string, string]> = [
    ['2026 Grant Proposal - Hearst Foundation.pdf', 'development', 'grant-proposals'],
    ['Q3 Grant Report.docx', 'development', 'grant-reports'],
    ['FY26 Budget.xlsx', 'finances', 'budgets'],
    ['Form 990 filed.pdf', 'finances', 'reports'],
    ['Gala run of show.docx', 'events', 'run-of-show'],
    ['Spring newsletter.pdf', 'development', 'marketing-materials'],
    ['Major gifts pipeline.xlsx', 'donors', 'major-gifts'],
    ['Theory of change v2.docx', 'programs', 'strategy'],
  ];

  it.each(cases)('files %s under %s / %s', (fileName, discipline, folder) => {
    const result = classifyUpload({ fileName, mimeType: pdf });
    expect(result.reason).toBe('filed');
    expect(result.path?.discipline).toBe(discipline);
    expect(result.path?.folder).toBe(folder);
    expect(result.confidence).toBeGreaterThanOrEqual(MIN_CONFIDENCE);
  });

  it('reads cheaply extracted body text when the name says nothing', () => {
    const fromNameAlone = classifyUpload({ fileName: 'doc1.txt', mimeType: 'text/plain' });
    expect(fromNameAlone.path).toBeNull();

    const withText = classifyUpload({
      fileName: 'doc1.txt',
      mimeType: 'text/plain',
      text: 'Grant proposal narrative for the Hearst Foundation, submitted by our funder liaison.',
    });
    expect(withText.path?.discipline).toBe('development');
  });
});

describe('classifyUpload: files it must refuse to place', () => {
  it('sends a file with no signal at all to Unfiled', () => {
    const result = classifyUpload({ fileName: 'IMG_4821.jpg', mimeType: 'image/jpeg' });
    expect(result.path).toBeNull();
    expect(result.reason).toBe('no-evidence');
    expect(result.confidence).toBe(0);
  });

  it('never lets a mime type alone file anything', () => {
    for (const [fileName, mimeType] of [
      ['scan001.pdf', pdf],
      ['Book1.xlsx', 'application/vnd.ms-excel'],
      ['Untitled document.docx', 'application/msword'],
    ]) {
      expect(classifyUpload({ fileName, mimeType }).path).toBeNull();
    }
  });

  it('sends a thin single signal to Unfiled rather than guessing', () => {
    // "proposal" alone is 0.35, under the bar. A proposal could be a grant
    // proposal or a vendor proposal, and we do not know which.
    const result = classifyUpload({ fileName: 'Proposal.docx' });
    expect(result.path).toBeNull();
    expect(result.reason).toBe('low-confidence');
    expect(result.confidence).toBeLessThan(MIN_CONFIDENCE);
  });

  it('sends a split signal to Unfiled even when confidence is high', () => {
    // A bare "report" is equally a grant report, a financial report and an
    // impact report. Every reading is plausible, so none of them may win.
    const result = classifyUpload({ fileName: 'Annual Report 2026.pdf', mimeType: pdf });
    expect(result.path).toBeNull();
    expect(['ambiguous', 'low-confidence']).toContain(result.reason);
    const [top, next] = result.ranked;
    if (top && next) expect(top.confidence - next.confidence).toBeLessThan(MIN_MARGIN);
  });

  it('explains the refusal in the words the dialog shows', () => {
    const result = classifyUpload({ fileName: 'IMG_4821.jpg', mimeType: 'image/jpeg' });
    expect(explainClassification(result)).toContain('Unfiled');
  });
});

describe('the donors and finances overlap', () => {
  /**
   * The customer reads donors as a subcategory of development, while donation
   * data also has to reach finance. The model is a weighted list, not a tree, so
   * one file can carry evidence for several disciplines at once and a later
   * cross-link is a weight change rather than a rewrite.
   */
  it('scores donation records for finances as well as donors', () => {
    const { ranked } = scoreDisciplines({ fileName: 'Donation records 2026.csv' });
    const names = ranked.map((entry) => entry.discipline);
    expect(names[0]).toBe('donors');
    expect(names).toContain('finances');
    const finances = ranked.find((entry) => entry.discipline === 'finances');
    expect(finances?.confidence).toBeGreaterThan(0);
  });

  it('files a donation receipt with the donor relationship, not with the money', () => {
    const result = classifyUpload({ fileName: 'Donation receipts Q1.pdf', mimeType: pdf });
    expect(result.path?.discipline).toBe('donors');
    expect(result.path?.folder).toBe('acknowledgements');
    // ...while finances still carries evidence, so a cross-link stays possible.
    expect(result.ranked.map((entry) => entry.discipline)).toContain('finances');
  });

  it('still files it under exactly one discipline, the strongest one', () => {
    const result = classifyUpload({ fileName: 'Donor thank you letters.docx' });
    expect(result.path?.discipline).toBe('donors');
    expect(result.path?.folder).toBe('acknowledgements');
  });
});

describe('readCheapText gating', () => {
  it('reads text-shaped files and refuses everything else', () => {
    expect(isCheaplyReadable({ name: 'notes.txt', type: 'text/plain', size: 100 })).toBe(true);
    expect(isCheaplyReadable({ name: 'list.csv', type: '', size: 100 })).toBe(true);
    expect(isCheaplyReadable({ name: 'deck.pdf', type: pdf, size: 100 })).toBe(false);
    // Too large to open cheaply: the name is signal enough.
    expect(isCheaplyReadable({ name: 'huge.csv', type: 'text/csv', size: 50_000_000 })).toBe(false);
  });
});
