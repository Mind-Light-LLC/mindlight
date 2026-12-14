import { describe, expect, it } from 'vitest';
import { GENESIS_ERROR_CODES } from './genesisTypes';
import {
  GENESIS_AUDIENCE_LABELS,
  GENESIS_COLUMN_TYPE_LABELS,
  GENESIS_COPY,
  GENESIS_MARK_LABELS,
  cannotShowActionAria,
  columnAudienceAria,
  columnNameAria,
  columnTypeAria,
  columnsGroupLabel,
  columnsHeadDetail,
  genesisErrorMessage,
  genesisSourceLabel,
  legacyStarterHead,
  markButtonLabel,
  moreChoicesLabel,
  moreColumnsLabel,
  proposedAnnouncement,
  provenanceSentence,
  removeSheetLabel,
  sheetChipDetail,
  starterCardsCount,
  starterCardsHead,
} from './genesisCopy';

const EM_OR_EN_DASH = /[\u2013\u2014]/;

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(collectStrings);
  }
  return [];
}

describe('genesisCopy', () => {
  it('contains zero em dashes or en dashes across all exported copy and builders', () => {
    const allStrings = [
      ...collectStrings(GENESIS_COPY),
      ...collectStrings(GENESIS_COLUMN_TYPE_LABELS),
      ...collectStrings(GENESIS_AUDIENCE_LABELS),
      ...collectStrings(GENESIS_MARK_LABELS),
      markButtonLabel('Housing', 'Civic Cyan'),
      sheetChipDetail(0, 0),
      sheetChipDetail(1, 1),
      sheetChipDetail(214, 6),
      removeSheetLabel('Landlords.xlsx'),
      columnsHeadDetail('Sheet1'),
      columnsGroupLabel('Landlords.xlsx'),
      columnNameAria('Phone'),
      columnTypeAria('Phone'),
      columnAudienceAria('Phone'),
      moreColumnsLabel(1),
      moreColumnsLabel(5),
      moreChoicesLabel(2),
      starterCardsHead('Housing Placements'),
      legacyStarterHead('Housing Placements'),
      starterCardsCount(4, 0),
      starterCardsCount(4, 1),
      starterCardsCount(4, 2),
      genesisSourceLabel({ kind: 'record', page: 'programs', fromLabel: 'Case Management' }),
      genesisSourceLabel({
        kind: 'record',
        page: 'grants',
        fromLabel: 'Grants',
        count: { value: 3, noun: 'awards' },
      }),
      genesisSourceLabel({ kind: 'new_list', listName: 'Placements' }),
      genesisSourceLabel({ kind: 'sheet', fileName: 'Landlords.xlsx', rowCount: 1 }),
      genesisSourceLabel({ kind: 'sheet', fileName: 'Landlords.xlsx', rowCount: 214 }),
      cannotShowActionAria('Unit inspections'),
      provenanceSentence(null, false),
      provenanceSentence('Landlords.xlsx', false),
      provenanceSentence('Landlords.xlsx', true),
      proposedAnnouncement('Housing', 1),
      proposedAnnouncement('Housing', 4),
      ...GENESIS_ERROR_CODES.map((code) => genesisErrorMessage(code)),
      genesisErrorMessage('create_failed'),
      genesisErrorMessage(null),
    ];

    for (const text of allStrings) {
      expect(text, `Found forbidden dash in: ${text}`).not.toMatch(EM_OR_EN_DASH);
    }
  });

  it('handles singular and plural forms in builders', () => {
    expect(sheetChipDetail(1, 1)).toBe('1 row, 1 column');
    expect(sheetChipDetail(214, 6)).toBe('214 rows, 6 columns');
    expect(starterCardsCount(4, 0)).toBe('4 ready');
    expect(starterCardsCount(4, 1)).toBe('4 ready, 1 needs a list');
    expect(starterCardsCount(4, 2)).toBe('4 ready, 2 need a list');
    expect(moreColumnsLabel(1)).toBe('and 1 more column');
    expect(moreColumnsLabel(3)).toBe('and 3 more columns');
    expect(provenanceSentence('Landlords.xlsx', false)).toContain('Landlords.xlsx');
    expect(provenanceSentence(null, false)).toBe(
      'Proposed by Phil from your words. Nothing is saved until you create it.',
    );
    expect(provenanceSentence('Landlords.xlsx', true)).toBe(
      'Proposed by Phil, then changed by you. Nothing is saved until you create it.',
    );
  });
});
