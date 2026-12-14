import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  findProgramCaseService,
  parseProgramCaseFromWorkspaceConfig,
  parseProgramCaseV1,
  programCasePersonNoun,
  PROGRAM_CASE_MAX_FIELDS,
  PROGRAM_CASE_MAX_SERVICES,
  PROGRAM_CASE_MAX_STAGES,
} from './programCaseV1';

const shelter = {
  caseVersion: 1,
  personNoun: 'survivor',
  services: [
    { id: 'shelter_night', label: 'Shelter night', unit: 'night' },
    { id: 'safety_plan', label: 'Safety planning session', unit: 'session' },
  ],
  stages: [
    { id: 'intake', label: 'Intake' },
    { id: 'housed', label: 'Housed', terminal: true },
  ],
  intakeFields: [
    { id: 'children', label: 'Children in care', kind: 'number' },
    {
      id: 'referral_source',
      label: 'Referral source',
      kind: 'select',
      options: ['Hotline', 'Police'],
    },
  ],
};

describe('parseProgramCaseV1', () => {
  it('parses a valid config and keeps ids as slugs', () => {
    const result = parseProgramCaseV1(shelter);
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.caseConfig?.personNoun).toBe('survivor');
    expect(result.caseConfig?.services.map((s) => s.id)).toEqual(['shelter_night', 'safety_plan']);
    expect(result.caseConfig?.stages[1]).toEqual({ id: 'housed', label: 'Housed', terminal: true });
    expect(result.caseConfig?.intakeFields[1].options).toEqual(['Hotline', 'Police']);
  });

  it('rejects a non-object root and a wrong version without throwing', () => {
    expect(parseProgramCaseV1(null).ok).toBe(false);
    expect(parseProgramCaseV1('x').ok).toBe(false);
    const wrong = parseProgramCaseV1({ ...shelter, caseVersion: 2 });
    expect(wrong.ok).toBe(false);
    expect(wrong.issues[0]).toMatch(/caseVersion must be 1/);
  });

  it('drops malformed entries and reports each one', () => {
    const result = parseProgramCaseV1({
      caseVersion: 1,
      services: [
        { id: 'Has Space', label: 'Bad id', unit: 'x' },
        { id: 'ok', label: '', unit: 'x' },
        { id: 'no_unit', label: 'No unit' },
        'not an object',
        { id: 'fine', label: 'Fine', unit: 'unit' },
      ],
      stages: [
        { id: 'a', label: 'A' },
        { id: 'a', label: 'Duplicate' },
      ],
      intakeFields: [
        { id: 'pick', label: 'Pick', kind: 'select' },
        { id: 'k', label: 'Kind?', kind: 'colour' },
        { id: 'flag', label: 'Flag', kind: 'boolean', required: true },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.caseConfig?.services.map((s) => s.id)).toEqual(['fine']);
    expect(result.caseConfig?.stages.map((s) => s.id)).toEqual(['a']);
    expect(result.caseConfig?.intakeFields).toEqual([
      { id: 'flag', label: 'Flag', kind: 'boolean', required: true },
    ]);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/Service 1 needs a slug id/),
        expect.stringMatching(/Service 2 needs a label/),
        expect.stringMatching(/Service 3 \(No unit\) needs a unit/),
        expect.stringMatching(/Service 4 must be an object/),
        expect.stringMatching(/Duplicate stage id "a"/),
        expect.stringMatching(/select with no options/),
        expect.stringMatching(/unsupported kind "colour"/),
      ]),
    );
  });

  it('caps every list and says so', () => {
    const many = (n: number, unit = 'u') =>
      Array.from({ length: n }, (_, i) => ({ id: `s${i}`, label: `S ${i}`, unit, kind: 'text' }));
    const result = parseProgramCaseV1({
      caseVersion: 1,
      services: many(PROGRAM_CASE_MAX_SERVICES + 1),
      stages: many(PROGRAM_CASE_MAX_STAGES + 1),
      intakeFields: many(PROGRAM_CASE_MAX_FIELDS + 1),
    });
    expect(result.caseConfig?.services).toHaveLength(PROGRAM_CASE_MAX_SERVICES);
    expect(result.caseConfig?.stages).toHaveLength(PROGRAM_CASE_MAX_STAGES);
    expect(result.caseConfig?.intakeFields).toHaveLength(PROGRAM_CASE_MAX_FIELDS);
    expect(result.issues.filter((i) => /only the first/.test(i))).toHaveLength(3);
  });

  it('accepts an empty catalog: a program with no services yet is still valid config', () => {
    const result = parseProgramCaseV1({ caseVersion: 1 });
    expect(result.ok).toBe(true);
    expect(result.caseConfig?.services).toEqual([]);
    expect(programCasePersonNoun(result.caseConfig)).toBe('person');
  });
});

describe('parseProgramCaseFromWorkspaceConfig', () => {
  it('distinguishes a missing workspace_config from an unset program_case_v1', () => {
    expect(parseProgramCaseFromWorkspaceConfig(null).issues).toEqual([
      'workspace_config is missing.',
    ]);
    expect(parseProgramCaseFromWorkspaceConfig({}).issues).toEqual(['program_case_v1 is not set.']);
    expect(parseProgramCaseFromWorkspaceConfig({ program_case_v1: shelter }).ok).toBe(true);
  });
});

describe('findProgramCaseService', () => {
  it('matches ids case-insensitively and returns null for a foreign id', () => {
    const cfg = parseProgramCaseV1(shelter).caseConfig;
    expect(findProgramCaseService(cfg, 'SHELTER_NIGHT')?.unit).toBe('night');
    expect(findProgramCaseService(cfg, 'legal_hour')).toBeNull();
    expect(findProgramCaseService(null, 'shelter_night')).toBeNull();
  });
});

describe('Edge mirror', () => {
  it('is byte-identical to the src grammar, imports excepted', () => {
    const root = path.resolve(__dirname, '..', '..');
    const strip = (s: string) =>
      s
        .replace(/(^|\n)import[^;]*;/g, '$1')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    const src = readFileSync(path.join(root, 'src/lib/programCaseV1.ts'), 'utf8');
    const edge = readFileSync(
      path.join(root, 'supabase/functions/_shared/programCaseV1.ts'),
      'utf8',
    );
    expect(strip(edge)).toBe(strip(src));
  });
});
