import { describe, expect, it } from 'vitest';
import { prepareMultiSourceDataset } from './multiSourceDeduplicator';

describe('multiSourceDeduplicator', () => {
  it('returns zeroed summary on empty source array and merges phone-matched email-less constituents across exports', () => {
    expect(prepareMultiSourceDataset([]).summary).toEqual({
      rawRows: 0,
      cleanedGifts: 0,
      deduplicatedConstituents: 0,
      duplicatesCollapsed: 0,
      matchingGiftRows: 0,
      detectedPresets: [],
    });

    const out = prepareMultiSourceDataset([
      {
        fileName: 'keela.csv',
        preset: 'keela',
        headers: [
          'Origin ID',
          'Name - First Name',
          'Name - Last Name',
          'Primary Phone',
          'Total Amount of Gift',
          'Date of Gift',
        ],
        rows: [
          {
            'Origin ID': 'K-500',
            'Name - First Name': 'Asha',
            'Name - Last Name': 'Patel',
            'Primary Phone': '(510) 555-0199',
            'Total Amount of Gift': '$150.00',
            'Date of Gift': '2026-08-10',
          },
        ],
      },
      {
        fileName: 'paybee.csv',
        preset: 'paybee',
        headers: [
          'Paddle Number',
          'Bidder Name',
          'Bidder Phone',
          'Paddle Raise Amount',
          'Event Date',
        ],
        rows: [
          {
            'Paddle Number': '12',
            'Bidder Name': 'Asha Patel',
            'Bidder Phone': '510-555-0199',
            'Paddle Raise Amount': '$500.00',
            'Event Date': '09/13/2026',
          },
        ],
      },
    ]);

    expect(out.summary).toEqual({
      rawRows: 2,
      cleanedGifts: 2,
      deduplicatedConstituents: 1,
      duplicatesCollapsed: 0,
      matchingGiftRows: 0,
      detectedPresets: ['keela', 'paybee'],
    });
  });
});
