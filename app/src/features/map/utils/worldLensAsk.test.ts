import { describe, expect, it, vi } from 'vitest';
import { askWorldLens, cameraFromBbox } from './worldLensAsk';
import type { WorldLensCall } from './worldLensRead';

const ok = (data: Record<string, unknown>): WorldLensCall => ({
  ok: true,
  data,
  provenance: {},
  error: null,
});
const reading = (placeId: string, value: number) => ({
  placeId,
  value,
  year: 2022,
  source: 'world_bank',
  seriesCode: 'SE.PRM.CMPT.FE.ZS',
  sourceUrl: 'https://data.worldbank.org/indicator/SE.PRM.CMPT.FE.ZS',
  rowRef: `world_bank:SE.PRM.CMPT.FE.ZS:${placeId}:2022`,
});

function fakeCall() {
  return vi.fn(async (verb: string, args: Record<string, string | number>) => {
    if (verb === 'world_rank') {
      return ok({
        readings: [reading('NER', 33), reading('TCD', 38)],
        gaps: 2,
        receipt: { line: 'Read World Bank SE.PRM.CMPT.FE.ZS for 180 countries, 2022' },
      });
    }
    if (verb === 'map_focus') {
      return ok({
        action: 'fitBounds',
        bbox: [0, 10, 24, 24],
        places: [
          { id: 'NER', name: 'Niger' },
          { id: 'TCD', name: 'Chad' },
        ],
        receipt: { line: `Framed ${String(args.places)}` },
      });
    }
    if (verb === 'world_who_works_here') {
      return ok({
        place: { id: args.place, name: args.place === 'NER' ? 'Niger' : 'Chad' },
        organizations:
          args.place === 'NER'
            ? [
                {
                  nonprofitId: 'org-1',
                  name: 'Geneva Learning Foundation',
                  category: 'Education',
                  city: 'Niamey',
                  basis: 'declared',
                },
              ]
            : [],
        receipt: { line: `Read the directory for ${String(args.place)}` },
      });
    }
    return ok({});
  });
}

describe('askWorldLens', () => {
  it('ranks, frames the places, lists who works there and keeps every receipt line', async () => {
    const call = fakeCall();
    const { answer, error } = await askWorldLens(
      'Where are girls least likely to finish school?',
      { kind: 'rank', code: 'girls_finishing_primary', order: 'lowest', limit: 5 },
      call,
    );
    expect(error).toBeNull();
    expect(answer?.headline).toBe(
      'Girls finishing primary school is lowest in Niger and Chad: 33% to 38% (World Bank, 2022).',
    );
    expect(answer?.camera).toEqual({ center: [12, 17], zoom: 2.6 });
    expect(answer?.responders.map((r) => r.name)).toEqual(['Geneva Learning Foundation']);
    expect(answer?.body).toContain(
      '1 organization on Mind Light work in these 2 countries, 1 by areas they declared',
    );
    expect(answer?.receipts[0]).toContain('SE.PRM.CMPT.FE.ZS');
    expect(answer?.receipts).toEqual([
      'Read World Bank SE.PRM.CMPT.FE.ZS for 180 countries, 2022',
      'Framed NER,TCD',
      'Read the directory for NER',
      'Read the directory for TCD',
    ]);
    expect(answer?.gaps).toContain('No data for 2 places; left unshaded.');
    expect(call).toHaveBeenCalledWith('map_focus', { places: 'NER,TCD' });
  });

  it('says plainly when nobody is listed and when a place is unknown', async () => {
    const empty = vi.fn(async (verb: string) =>
      verb === 'map_focus'
        ? ({
            ok: false,
            data: {},
            provenance: {},
            error: 'Unknown place "Narnia".',
          } as WorldLensCall)
        : ok({}),
    );
    const { answer, error } = await askWorldLens(
      'Who is working in Narnia?',
      { kind: 'who', place: 'Narnia', cause: null },
      empty,
    );
    expect(answer).toBeNull();
    expect(error?.message).toBe('Unknown place "Narnia".');
  });

  it('turns a bbox into a camera and refuses a malformed one', () => {
    expect(cameraFromBbox([0, 0, 1, 1])).toEqual({ center: [0.5, 0.5], zoom: 7 });
    expect(cameraFromBbox(null)).toBeNull();
  });
});
