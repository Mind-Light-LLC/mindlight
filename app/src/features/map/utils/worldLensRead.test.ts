import { describe, expect, it } from 'vitest';
import { parseIndicatorRow, parseWorldLensSeries } from './worldLensRead';

const READING = {
  code: 'poverty',
  placeId: 'NER',
  label: 'Living in extreme poverty',
  unit: 'percent',
  source: 'world_bank_pip',
  sourceUrl: 'https://pip.worldbank.org/',
  seriesCode: 'SI.POV.DDAY',
  year: 2021,
  value: 50.6,
  rowRef: 'world_bank_pip:SI.POV.DDAY:NER:2021',
};

describe('parseWorldLensSeries', () => {
  it('keeps every reading with its row reference and drops gaps', () => {
    const { data, error } = parseWorldLensSeries({
      ok: true,
      data: {
        readings: [READING, { ...READING, placeId: 'SOM', reason: 'no_data', note: 'skipped' }],
        receipt: { line: 'Read World Bank PIP SI.POV.DDAY for 1 country, 2021' },
        unavailableReason: null,
      },
      provenance: { source: 'world_bank_pip', asOf: '2026-10-12T20:00:00.000Z' },
    });
    expect(error).toBeNull();
    expect(data?.rows).toEqual([parseIndicatorRow(READING)]);
    expect(data?.rows[0]?.rowRef).toBe('world_bank_pip:SI.POV.DDAY:NER:2021');
    expect(data?.asOf).toBe('2026-10-12T20:00:00.000Z');
    expect(data?.receiptLine).toContain('SI.POV.DDAY');
    const empty = parseWorldLensSeries({
      ok: true,
      data: { readings: [], unavailableReason: 'unicef is not wired in this build.' },
    });
    expect(empty.data?.rows).toEqual([]);
    expect(empty.data?.note).toMatch(/not wired/);
  });

  it('turns a verb refusal into an error and never into rows', () => {
    const { data, error } = parseWorldLensSeries({ ok: false, error: 'Unknown indicator.' });
    expect(data).toBeNull();
    expect(error?.message).toBe('Unknown indicator.');
    expect(parseWorldLensSeries(null).error).not.toBeNull();
  });

  it('refuses a reading with no value, no year or no row reference', () => {
    expect(parseIndicatorRow({ ...READING, value: 'fifty' })).toBeNull();
    expect(parseIndicatorRow({ ...READING, year: 2021.5 })).toBeNull();
    expect(parseIndicatorRow({ ...READING, rowRef: '' })).toBeNull();
  });
});
