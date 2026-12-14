import { describe, expect, it, vi } from 'vitest';
import { gapSentence, loadPlaceReport } from './worldLensPlace';
import type { WorldLensCall } from './worldLensRead';

const ok = (data: Record<string, unknown>): WorldLensCall => ({
  ok: true,
  data,
  provenance: {},
  error: null,
});
const reading = (code: string, value: number) => ({
  placeId: 'NER',
  value,
  year: 2022,
  source: 'world_bank',
  seriesCode: 'X',
  sourceUrl: 'https://x',
  rowRef: `world_bank:X:NER:2022`,
  code,
});

const call = vi.fn(async (verb: string, args: Record<string, string | number>) => {
  if (verb === 'world_indicator') {
    if (args.code === 'homelessness')
      return ok({
        readings: [{ placeId: 'NER', reason: 'no_source', note: 'No global source.' }],
        receipt: { line: 'no source for homelessness' },
      });
    if (args.code === 'adult_literacy')
      return ok({
        readings: [reading('adult_literacy', 38)],
        receipt: { line: 'Read SE.ADT.LITR.ZS for NER, 2022' },
      });
    return ok({ readings: [{ placeId: 'NER', reason: 'no_data', note: 'unicef is not wired.' }] });
  }
  if (verb === 'world_who_works_here') {
    return ok({
      organizations: [
        {
          nonprofitId: 'b',
          name: 'Located Org',
          city: 'Niamey',
          basis: 'located',
          geometry: { kind: 'pin', latitude: 1, longitude: 1 },
        },
        {
          nonprofitId: 'a',
          name: 'Declared Org',
          category: 'Education',
          basis: 'declared',
          geometry: { kind: 'admin', placeIds: ['NER', 'MLI'] },
        },
      ],
      receipt: { line: 'Read the directory for NER' },
    });
  }
  return ok({ action: 'fitBounds', bbox: [0, 11, 16, 23], receipt: { line: 'Framed NER' } });
});

describe('loadPlaceReport', () => {
  it('prints a value with its source and year, No data yet with the reason, declared orgs first, and the declared geometry', async () => {
    const { report, error } = await loadPlaceReport(
      { id: 'NER', name: 'Niger', region: 'Western Africa' },
      call,
    );
    expect(error).toBeNull();
    const literacy = report?.tiles.find((t) => t.code === 'adult_literacy');
    expect(literacy).toMatchObject({ value: '62%', note: 'World Bank, 2022' });
    expect(report?.tiles.find((t) => t.code === 'homelessness')).toMatchObject({
      value: null,
      note: 'No global source.',
    });
    expect(report?.orgs.map((o) => o.name)).toEqual(['Declared Org', 'Located Org']);
    expect(report?.declaredPlaceIds).toEqual(['NER', 'MLI']);
    expect(report?.camera).toEqual({ center: [8, 17], zoom: 3.8 });
    expect(report?.receipts).toContain('Read the directory for NER');
    expect(report?.gapSentence).toContain('No reading yet for living in poverty');
    expect(report?.gapSentence).toContain('2 on Mind Light, 1 by areas they declared');
  });

  it('never prints a zero for an empty place', () => {
    expect(gapSentence([], [])).toBe(
      'Every lens has a reading here. No organization on Mind Light has declared or located work here yet.',
    );
  });
});
