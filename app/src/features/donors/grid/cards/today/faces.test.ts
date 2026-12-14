import { describe, expect, it } from 'vitest';
import type { AttentionDonor } from '../../../donor-attention/attentionSignals';
import type { LapsedDonor, RetentionYear } from '../../../donor-reports/reportsSeries';
import type { CardGiving, DonorPeople } from '../../data/DonorCardData';
import { TODAY_SOURCE, lapsedFace, todayFace } from './faces';

const donor = (id: string, name = id): AttentionDonor => ({
  id,
  name,
  daysSinceLastGift: 3,
  readiness: null,
});

/** Ada is on two lists and counts once; Ben has no recorded name. */
function people(over: Partial<DonorPeople> = {}): DonorPeople {
  return {
    donors: [donor('ada')],
    loading: false,
    error: null,
    contactsTruncated: false,
    giftsOnRecord: 9,
    cadenceDays: 90,
    thankYous: [],
    thankYousOpen: [donor('ada', 'Ada'), donor('ben', ' ')],
    lapsing: [donor('cy', 'Cy')],
    lapsingTotal: 500,
    rising: [donor('ada', 'Ada'), donor('dee', 'Dee')],
    newDonors: [],
    week: { gifts: 2, amount: 350 },
    retention: { rate: 0.64, year: 2025 },
    ...over,
  };
}

const nobody = { thankYousOpen: [], lapsing: [], rising: [] };

describe('todayFace', () => {
  it('counts each person once across the lists its pop-up shows', () => {
    expect(todayFace(people(), '1x1')).toMatchObject({
      state: 'ready',
      value: 4,
      line: 'people worth a note today',
      flag: true,
      stats: [],
      people: [],
      hidden: 0,
      notes: [],
    });
  });

  it('shows more as the card grows', () => {
    expect(todayFace(people(), 'wide').stats).toEqual([
      { label: 'To thank', value: 2, format: 'count' },
      { label: 'Gone quiet', value: 1, format: 'count' },
      { label: 'Becoming major', value: 2, format: 'count' },
    ]);
    const tall = todayFace(people(), 'tall');
    expect(tall.stats).toEqual([]);
    expect(tall.people).toEqual([
      { id: 'ada', name: 'Ada', list: 'To thank' },
      { id: 'ben', name: 'Anonymous', list: 'To thank' },
      { id: 'cy', name: 'Cy', list: 'Gone quiet' },
      { id: 'dee', name: 'Dee', list: 'Becoming major' },
    ]);
    const large = todayFace(people(), 'large');
    expect(large.stats.slice(3)).toEqual([
      { label: 'gifts this week', value: 2, format: 'count' },
      { label: 'given this week', value: 350, format: 'money' },
      { label: 'came back in 2025', value: 0.64, format: 'percent' },
    ]);
    expect(large.people).toHaveLength(4);
  });

  it('names its To thank rule: a gift not yet thanked in Mind Light', () => {
    expect(todayFace(people(), '1x1').source).toBe(TODAY_SOURCE);
    expect(TODAY_SOURCE).toContain('recent givers with a gift not yet thanked in Mind Light');
  });

  it('says how many names a capped list leaves out', () => {
    const many = { ...nobody, thankYousOpen: Array.from({ length: 7 }, (_, i) => donor(`d${i}`)) };
    expect(todayFace(people(many), 'tall')).toMatchObject({ value: 7, hidden: 2 });
    expect(todayFace(people(many), 'large')).toMatchObject({ value: 7, hidden: 3 });
  });

  it('leaves retention off and says why when no full year is held', () => {
    const face = todayFace(people({ retention: { rate: null, year: null } }), 'large');
    expect(face.stats.map((stat) => stat.format)).not.toContain('percent');
    expect(face.notes).toEqual([
      'There is no full year to compare yet, so retention is not shown.',
    ]);
  });

  it('says the lists may be short when the contacts read hit its ceiling', () => {
    expect(todayFace(people({ contactsTruncated: true }), '1x1').notes).toEqual([
      'Not every contact loaded, so these lists may be short.',
    ]);
  });

  it('draws a real zero as a zero', () => {
    expect(todayFace(people(nobody), 'tall')).toMatchObject({
      state: 'ready',
      value: 0,
      flag: false,
      line: 'Nobody is waiting on a note today.',
      hidden: 0,
    });
  });

  it('keeps the lists while contacts load, once gift rows have built donors', () => {
    expect(todayFace(people({ loading: true }), '1x1').state).toBe('ready');
  });

  it('puts no number on a face that is loading, failed, or has nothing recorded', () => {
    const faces = [
      todayFace(people({ loading: true, donors: [] }), 'large'),
      todayFace(people({ error: 'timeout' }), 'large'),
      todayFace(people({ giftsOnRecord: 0 }), 'large'),
    ];
    expect(faces.map((face) => face.state)).toEqual(['loading', 'error', 'empty']);
    for (const face of faces) {
      expect(face).toMatchObject({ value: null, flag: false, stats: [], people: [], notes: [] });
    }
    expect(faces[2].line).toBe(
      'No gifts are recorded yet, so there is nobody to suggest a note for.',
    );
  });
});

const yearRow = (year: number): RetentionYear => ({
  year,
  donors: 2,
  gifts: 2,
  total: 750,
  priorYearDonors: 0,
  retained: 0,
  retentionRate: null,
  newDonors: 2,
  lapsed: 0,
  partialYear: year === 2026,
});

const lapsed = (name: string, lifetimeTotal: number): LapsedDonor => ({
  key: name,
  name,
  email: '',
  lifetimeTotal,
  giftCount: 1,
  lastGift: '2025-05-20',
  lastGiftYear: 2025,
});

function giving(over: Partial<CardGiving> = {}): CardGiving {
  return {
    year: 2026,
    set: { donors: [], excludedGifts: 0, countedGifts: 4 },
    retention: { years: [yearRow(2026), yearRow(2025)], transitions: 0, totalGifts: 4 },
    thisYear: { year: 2026, amounts: [], average: null, median: null, months: [] },
    lybunt: [lapsed('Eve', 250), lapsed('Gus', 1000)],
    ...over,
  };
}

describe('lapsedFace', () => {
  it('counts LYBUNT on the calendar year and names the rule', () => {
    expect(lapsedFace(giving())).toMatchObject({
      state: 'ready',
      value: 2,
      flag: true,
      line: '$1,250 given by them to date',
      source: 'Gave in 2025, not yet in 2026. Calendar years, by the date each gift was received.',
    });
  });

  it('draws nobody missing as a real zero', () => {
    expect(lapsedFace(giving({ lybunt: [] }))).toMatchObject({
      state: 'ready',
      value: 0,
      flag: false,
      line: 'Nobody who gave in 2025 is missing from 2026 yet.',
    });
  });

  it('holds no number when the record cannot say who went quiet', () => {
    const noGifts = giving({ set: { donors: [], excludedGifts: 0, countedGifts: 0 }, lybunt: [] });
    expect(lapsedFace(noGifts)).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No gifts are recorded yet, so nobody can be counted.',
    });
    const noLastYear = giving({
      retention: { years: [yearRow(2026)], transitions: 0, totalGifts: 2 },
      lybunt: [],
    });
    expect(lapsedFace(noLastYear)).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No gifts are recorded for 2025, so nobody can have gone quiet since.',
    });
  });
});
