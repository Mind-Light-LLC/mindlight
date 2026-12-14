import { describe, expect, it } from 'vitest';
import type { WorldLensIndicatorRow } from './worldLensRead';
import { worldLensOption } from './worldLensCatalog';
import {
  WORLD_LENS_RAMP,
  WORLD_LENS_TRANSPARENT,
  WORLD_LENS_WORLDVIEW_FILTER,
  formatWorldLensValue,
  latestWorldLensReadings,
  summarizeWorldLensReadings,
  worldLensFillColorExpression,
  worldLensNoDataFilter,
  worldLensRampColor,
  worldLensRampStops,
} from './worldLensRamp';

function row(partial: Partial<WorldLensIndicatorRow> & { placeId: string }): WorldLensIndicatorRow {
  return {
    year: 2022,
    value: 50,
    source: 'world_bank',
    seriesCode: 'SE.ADT.LITR.ZS',
    sourceUrl: 'https://data.worldbank.org/indicator/SE.ADT.LITR.ZS',
    rowRef: `world_bank:SE.ADT.LITR.ZS:${partial.placeId}:${partial.year ?? 2022}`,
    confidence: null,
    ...partial,
  };
}

const AS_OF = '2026-10-12T20:00:00.000Z';

const POVERTY = worldLensOption('poverty');
const LITERACY = worldLensOption('adult_literacy');
const GIRLS = worldLensOption('girls_finishing_primary');
const BIRTHS = worldLensOption('births_per_woman');

describe('latestWorldLensReadings', () => {
  it('keeps the newest year per place whatever the row order', () => {
    const readings = latestWorldLensReadings(
      [
        row({ placeId: 'KEN', year: 2018, value: 30 }),
        row({ placeId: 'KEN', year: 2022, value: 35 }),
        row({ placeId: 'KEN', year: 2020, value: 32 }),
        row({ placeId: 'NER', year: 2021, value: 48 }),
      ],
      POVERTY,
    );
    expect(readings.get('KEN')?.year).toBe(2022);
    expect(readings.get('KEN')?.value).toBe(35);
    expect(readings.get('NER')?.rowRef).toBe('world_bank:SE.ADT.LITR.ZS:NER:2021');
  });

  it('turns the literacy rate around and keeps the published number beside it', () => {
    const readings = latestWorldLensReadings([row({ placeId: 'NER', value: 38 })], LITERACY);
    expect(readings.get('NER')?.value).toBe(62);
    expect(readings.get('NER')?.publishedValue).toBe(38);
  });
});

describe('the ramp', () => {
  it('deepens as a share grows', () => {
    expect(worldLensRampColor(12, POVERTY)).toBe(WORLD_LENS_RAMP[0]);
    expect(worldLensRampColor(40, POVERTY)).toBe(WORLD_LENS_RAMP[1]);
    expect(worldLensRampColor(79.9, POVERTY)).toBe(WORLD_LENS_RAMP[2]);
    expect(worldLensRampColor(95, POVERTY)).toBe(WORLD_LENS_RAMP[3]);
  });

  it('reads the other way when higher is better, so a low completion rate is the deep fill', () => {
    expect(worldLensRampColor(20, GIRLS)).toBe(WORLD_LENS_RAMP[3]);
    expect(worldLensRampColor(95, GIRLS)).toBe(WORLD_LENS_RAMP[0]);
    expect(worldLensRampStops(GIRLS).map((s) => s.label)).toEqual([
      'Under 40%',
      '40 to 60%',
      '60 to 80%',
      'Nearly all',
    ]);
  });

  it('counts births per woman, not percent', () => {
    expect(worldLensRampStops(BIRTHS).map((s) => s.label)).toEqual([
      'Under 2',
      '2 to 3',
      '3 to 5',
      '5 or more',
    ]);
    expect(worldLensRampColor(6.2, BIRTHS)).toBe(WORLD_LENS_RAMP[3]);
    expect(formatWorldLensValue(4.63, BIRTHS)).toBe('4.6');
    expect(formatWorldLensValue(37.6, POVERTY)).toBe('38%');
  });
});

describe('the expressions', () => {
  it('matches each ISO-3 to its ramp colour and leaves everything else transparent', () => {
    const readings = latestWorldLensReadings(
      [row({ placeId: 'KEN', value: 35 }), row({ placeId: 'NER', value: 85 })],
      POVERTY,
    );
    expect(worldLensFillColorExpression(readings, POVERTY)).toEqual([
      'match',
      ['get', 'iso_3166_1_alpha_3'],
      'KEN',
      WORLD_LENS_RAMP[0],
      'NER',
      WORLD_LENS_RAMP[3],
      WORLD_LENS_TRANSPARENT,
    ]);
  });

  it('is the transparent literal with no readings, because an empty match is invalid', () => {
    expect(worldLensFillColorExpression(new Map(), POVERTY)).toBe(WORLD_LENS_TRANSPARENT);
  });

  it('hatches the shown polygons whose country has no reading', () => {
    const readings = latestWorldLensReadings([row({ placeId: 'KEN' })], POVERTY);
    expect(worldLensNoDataFilter(readings)).toEqual([
      'all',
      WORLD_LENS_WORLDVIEW_FILTER,
      ['!', ['in', ['get', 'iso_3166_1_alpha_3'], ['literal', ['KEN']]]],
    ]);
    expect(worldLensNoDataFilter(new Map())).toBe(WORLD_LENS_WORLDVIEW_FILTER);
  });
});

describe('summarizeWorldLensReadings', () => {
  it('reports the newest year and read time, and nulls with nothing read', () => {
    const readings = latestWorldLensReadings(
      [row({ placeId: 'KEN', year: 2020 }), row({ placeId: 'NER', year: 2023 })],
      POVERTY,
      AS_OF,
    );
    expect(summarizeWorldLensReadings(readings)).toEqual({
      count: 2,
      latestYear: 2023,
      readAt: '2026-10-12T20:00:00.000Z',
    });
    expect(summarizeWorldLensReadings(new Map()).latestYear).toBeNull();
  });
});
