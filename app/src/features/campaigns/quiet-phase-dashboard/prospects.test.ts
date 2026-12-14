/**
 * The rule half of T081. `QuietPhaseDashboard.test.tsx` proves the tile renders
 * this; these prove the rule itself, and the one that matters most is the first
 * describe: an absent source and an empty result must not produce the same
 * answer. That collapse is exactly what shipped, as `prospects={[]}`.
 */
import { describe, it, expect } from 'vitest';
import {
  prospectSubvalue,
  prospectValue,
  readProspects,
  topProspectsIdentified,
} from './prospects';

describe('readProspects', () => {
  it('is unmeasured when there is no source to read', () => {
    expect(readProspects(null)).toEqual({ measured: false, count: 0, solicitedCount: 0 });
    expect(readProspects(undefined)).toEqual({ measured: false, count: 0, solicitedCount: 0 });
    expect(readProspects()).toEqual({ measured: false, count: 0, solicitedCount: 0 });
  });

  it('distinguishes a real empty result from an absent source', () => {
    // Both counts are 0. The difference is whether anybody counted, and every
    // honest thing the tile says downstream hangs off this flag.
    expect(readProspects([]).measured).toBe(true);
    expect(readProspects(null).measured).toBe(false);
  });

  it('counts identified prospects and the ones that have been asked', () => {
    const reading = readProspects([
      { stage: 'identify' },
      { stage: 'qualify' },
      { stage: 'cultivate' },
      { stage: 'solicit' },
      { stage: 'solicit' },
    ]);

    expect(reading).toEqual({ measured: true, count: 5, solicitedCount: 2 });
  });

  it('keeps counting a prospect as solicited once the gift lands', () => {
    // The deleted component tested `stage === 'solicit'` alone, so a prospect
    // moving to steward silently dropped out of the solicited count. A number
    // that falls when the ask SUCCEEDS is worse than no number.
    const reading = readProspects([{ stage: 'solicit' }, { stage: 'steward' }]);

    expect(reading.solicitedCount).toBe(2);
  });

  it('reads a stage whatever its casing or padding', () => {
    expect(readProspects([{ stage: ' Solicit ' }, { stage: 'STEWARD' }]).solicitedCount).toBe(2);
  });

  it('treats a missing stage as identified but not asked', () => {
    const reading = readProspects([{}, { stage: null }, { stage: '' }]);

    expect(reading).toEqual({ measured: true, count: 3, solicitedCount: 0 });
  });
});

describe('prospect tile copy', () => {
  it('holds the number slot with a dash rather than a fabricated zero', () => {
    expect(prospectValue(readProspects(null))).toBe('—');
    expect(prospectSubvalue(readProspects(null))).toBe('Not tracked yet');
  });

  it('reports the real figures once something is measured', () => {
    const reading = readProspects([{ stage: 'solicit' }, { stage: 'identify' }]);

    expect(prospectValue(reading)).toBe('2');
    expect(prospectSubvalue(reading)).toBe('1 solicited');
  });

  it('says zero out loud when a source genuinely returned nothing', () => {
    expect(prospectValue(readProspects([]))).toBe('0');
    expect(prospectSubvalue(readProspects([]))).toBe('0 solicited');
  });
});

describe('topProspectsIdentified', () => {
  it('never completes on an unmeasured reading', () => {
    expect(topProspectsIdentified(readProspects(null))).toBe(false);
    // Not even with a threshold an unread source would trivially clear.
    expect(topProspectsIdentified(readProspects(null), 0)).toBe(false);
  });

  it('completes at the threshold and not below it', () => {
    const list = (n: number) => Array.from({ length: n }, () => ({ stage: 'identify' }));

    expect(topProspectsIdentified(readProspects(list(19)))).toBe(false);
    expect(topProspectsIdentified(readProspects(list(20)))).toBe(true);
    expect(topProspectsIdentified(readProspects(list(25)))).toBe(true);
  });
});
