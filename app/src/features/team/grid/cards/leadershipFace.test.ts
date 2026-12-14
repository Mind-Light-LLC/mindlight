import { describe, expect, it } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import { readOf } from '../data/teamPageData';
import { teamPageFixture } from '../data/teamPageFixture';
import {
  LEADERSHIP_EMPTY,
  LEADERSHIP_FAILED,
  humanizeSourceSystem,
  leadershipFace,
  leadershipRosterModel,
} from './leadershipFace';

const page = teamPageFixture();
const facts = page.orgFacts ?? [];
const reads = (orgRecord: ReturnType<typeof readOf>) => ({ ...page.reads, orgRecord });

describe('leadershipFace', () => {
  it('names each seat with since when and whether a person confirmed it', () => {
    const holder = (role: string, name: string, since: string, sourceSystem: string) => {
      const confirmed = sourceSystem === 'workspace';
      return { assertionId: `fact-${role}`, name, since, confirmed, sourceSystem };
    };
    const maya = holder('chief_executive', 'Maya Ortiz', '2021-03-01', 'workspace');
    // No start date on the fact: the record's own valid-from stands in.
    const grace = holder('chairperson', 'Grace Okafor', '2023-07-01', 'irs_990');
    expect(leadershipFace(page)).toEqual({
      state: 'ready',
      seats: [
        { role: 'chief_executive', label: 'Chief executive', holder: maya },
        { role: 'chairperson', label: 'Board chair', holder: grace },
      ],
      onRecord: { value: 2, of: 2, unit: 'seats on record' },
      confirmed: { value: 1, of: 2, unit: 'confirmed' },
    });
  });

  it('is hidden under the Settings gate, whatever the read holds', () => {
    const off = { ...page, orgRecordVisible: false };
    expect(leadershipFace(off)).toEqual({ state: 'hidden' });
    expect(leadershipFace({ ...off, orgFacts: null, reads: reads(readOf(false, 'x')) })).toEqual({
      state: 'hidden',
    });
  });

  it('leaves a seat empty when the record names nobody current in it', () => {
    const closed = { ...facts[1], valid_to: '2026-06-30T00:00:00Z' };
    const face = leadershipFace({ ...page, orgFacts: [facts[0], closed] });
    if (face.state !== 'ready') throw new Error(`expected ready, got ${face.state}`);
    expect(face.seats[1]).toEqual({ role: 'chairperson', label: 'Board chair', holder: null });
    expect(face.onRecord).toEqual({ value: 1, of: 2, unit: 'seat on record' });
    expect(face.confirmed).toEqual({ value: 1, of: 1, unit: 'confirmed' });
  });

  it('is empty when the record names neither, and never invents a name', () => {
    const empty = { state: 'empty', sentence: LEADERSHIP_EMPTY };
    expect(leadershipFace({ ...page, orgFacts: [] })).toEqual(empty);
    const other = { ...facts[0], field_key: 'identity.legal_form' };
    expect(leadershipFace({ ...page, orgFacts: [other] })).toEqual(empty);
  });

  it('is loading or failed with the read, never an empty record', () => {
    expect(leadershipFace({ ...page, reads: reads(readOf(true, null)) }).state).toBe('loading');
    const failed = { state: 'failed', sentence: LEADERSHIP_FAILED };
    expect(leadershipFace({ ...page, reads: reads(readOf(false, 'x')) })).toEqual(failed);
    expect(leadershipFace({ ...page, orgFacts: null })).toEqual(failed);
  });
});

describe('humanizeSourceSystem and leadershipRosterModel', () => {
  const wideView: StencilView = { size: cardSize(2, 1), sizeClass: 'wide', visibility: 'full' };

  it('translates raw source keys into plain language', () => {
    expect(humanizeSourceSystem('irs_990')).toBe('IRS 990');
    expect(humanizeSourceSystem('irs_990pf')).toBe('IRS 990-PF');
    expect(humanizeSourceSystem('wikidata')).toBe('Wikidata');
    expect(humanizeSourceSystem('custom_filing')).toBe('custom filing');
  });

  it('builds leadership roster with humanized provenance and hides names at summary', () => {
    const face = leadershipFace(page);
    const full = leadershipRosterModel(face, wideView);
    expect(full.total).toBe(2);
    expect(full.unit).toBe('of 2 seats on record');
    expect(full.members).toEqual([
      {
        id: 'chief_executive',
        title: 'Maya Ortiz',
        detail: 'Chief executive · Since 2021',
        status: { label: 'Confirmed', tone: 'ok' },
        kind: 'person',
      },
      {
        id: 'chairperson',
        title: 'Grace Okafor',
        detail: 'Board chair · Since 2023',
        status: { label: 'From IRS 990', tone: 'quiet' },
        kind: 'person',
      },
    ]);
    expect(full.byStatus).toEqual([
      { label: 'Confirmed', tone: 'ok', count: 1 },
      { label: 'From filing', tone: 'quiet', count: 1 },
    ]);

    const summary = leadershipRosterModel(face, { ...wideView, visibility: 'summary' });
    expect(summary.members).toEqual([]);
    expect(summary.byStatus).toEqual(full.byStatus);
  });
});
