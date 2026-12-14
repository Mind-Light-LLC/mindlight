import { describe, expect, it } from 'vitest';
import {
  buildProgramModelV1,
  extractSampleValues,
  parseProgramModelV1,
  seedReviewState,
  type ProgramModelDraft,
} from './programModelV1';

const DRAFT: ProgramModelDraft = {
  version: 1,
  archetype: { value: 'episodic', provenance: 'archetype', evidence: ['casework family default'] },
  personLabel: { value: 'participant', provenance: 'observed', evidence: ['Participant ID'] },
  nouns: { value: ['person', 'service_delivery'], provenance: 'authored', evidence: ['apricot'] },
  enrollmentFields: [
    {
      key: 'location',
      label: 'Site',
      type: 'string',
      provenance: 'authored',
      evidence: ['apricot'],
    },
    {
      key: 'safety_plan_status',
      label: 'Safety Plan Status',
      type: 'string',
      provenance: 'observed',
      evidence: ['Safety Plan Status'],
    },
  ],
  serviceTypes: { value: ['Shelter night'], provenance: 'observed', evidence: ['sampled rows'] },
  confidentiality: { value: 'restricted', provenance: 'authored', evidence: ['service_delivery'] },
  gaps: ['Case note bodies are not imported.'],
  matchedConnectors: ['apricot'],
  unclaimedHeaders: ['Protective Order?'],
};

describe('parseProgramModelV1', () => {
  it('round-trips what buildProgramModelV1 writes', () => {
    const model = buildProgramModelV1(seedReviewState(DRAFT), '2026-08-29T00:00:00.000Z');
    const parsed = parseProgramModelV1(JSON.parse(JSON.stringify(model)));
    expect(parsed).toEqual(model);
  });

  it('returns null for garbage, wrong versions, and missing person label', () => {
    expect(parseProgramModelV1(null)).toBeNull();
    expect(parseProgramModelV1('model')).toBeNull();
    expect(parseProgramModelV1({ version: 2, personLabel: 'client' })).toBeNull();
    expect(parseProgramModelV1({ version: 1, personLabel: '   ' })).toBeNull();
  });

  it('fails closed on an unrecognised confidentiality value', () => {
    // A typo in stored config must not widen who can reach a record. The
    // mistake direction that only inconveniences is the one we accept.
    const parsed = parseProgramModelV1({
      version: 1,
      personLabel: 'survivor',
      confidentiality: 'everyone',
    });
    expect(parsed?.confidentiality).toBe('restricted');
  });

  it('keeps sealed when a person chose it', () => {
    const parsed = parseProgramModelV1({
      version: 1,
      personLabel: 'survivor',
      confidentiality: 'sealed',
    });
    expect(parsed?.confidentiality).toBe('sealed');
  });

  it('drops malformed fields and defaults their optional parts', () => {
    const parsed = parseProgramModelV1({
      version: 1,
      personLabel: 'guest',
      fields: [{ key: 'household_size' }, { label: 'No key' }, 'nope'],
    });
    expect(parsed?.fields).toEqual([
      { key: 'household_size', label: 'household_size', type: 'string', provenance: 'inferred' },
    ]);
  });
});

describe('seedReviewState / buildProgramModelV1', () => {
  it('seeds editable state from the draft values, dropping evidence detail', () => {
    const state = seedReviewState(DRAFT);
    expect(state.personLabel).toBe('participant');
    expect(state.confidentiality).toBe('restricted');
    expect(state.fields).toHaveLength(2);
    expect(state.unclaimedHeaders).toEqual(['Protective Order?']);
  });

  it('builds a model that keeps a human sealed choice and trims noise', () => {
    const state = seedReviewState(DRAFT);
    state.confidentiality = 'sealed';
    state.serviceTypes = [' Shelter night ', '', 'Advocacy session'];
    state.personLabel = '  survivor ';
    const model = buildProgramModelV1(state, '2026-08-29T00:00:00.000Z');
    expect(model.confidentiality).toBe('sealed');
    expect(model.personLabel).toBe('survivor');
    expect(model.serviceTypes).toEqual(['Shelter night', 'Advocacy session']);
    expect(model.confirmedAt).toBe('2026-08-29T00:00:00.000Z');
  });
});

describe('extractSampleValues', () => {
  it('collects distinct trimmed values per header', () => {
    const rows = [
      { Service: 'Shelter night', Site: 'North' },
      { Service: 'Shelter night', Site: 'South' },
      { Service: 'Advocacy session', Site: 'North' },
    ];
    const out = extractSampleValues(['Service', 'Site'], rows);
    expect(out.Service).toEqual(['Shelter night', 'Advocacy session']);
    expect(out.Site).toEqual(['North', 'South']);
  });

  it('drops long values instead of truncating them', () => {
    // A truncated case note is still a case note. Anything over the length cap
    // never leaves the browser.
    const note = 'Client disclosed a detailed history that absolutely must stay local '.repeat(3);
    const out = extractSampleValues(['Notes'], [{ Notes: note }], { maxLen: 60 });
    expect(out.Notes).toBeUndefined();
  });

  it('caps distinct values and sampled rows', () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({ Kind: `kind-${i}` }));
    const out = extractSampleValues(['Kind'], rows, { maxRows: 100, maxDistinct: 10 });
    expect(out.Kind).toHaveLength(10);
  });

  it('ignores blank and non-string cells', () => {
    const out = extractSampleValues(['A'], [{ A: '  ' }, { A: 7 as unknown as string }]);
    expect(out.A).toBeUndefined();
  });
});
