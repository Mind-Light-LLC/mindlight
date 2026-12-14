import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { classifyOperatingScale, type ScaleEvidence } from './operatingScaleClassifier';

/**
 * Parity guard. This module is canonical; scripts/tools/nonprofit_operating_scale.py
 * mirrors it and is what the Python import pipeline calls. Both sides assert the same
 * fixture, so a rule changed on one side without the other fails a test rather than
 * silently classifying an organization differently from the importer that created it.
 *
 * Python side: scripts/tools/test_nonprofit_operating_scale.py
 */
type ParityCase = {
  why: string;
  input: ScaleEvidence;
  expect: { scale: string; rule: string };
};

const fixturePath = resolve(__dirname, '../../scripts/tools/operating_scale_parity_cases.json');
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as { cases: ParityCase[] };

describe('operating scale parity fixture (TypeScript side)', () => {
  it('has cases', () => {
    expect(fixture.cases.length).toBeGreaterThan(15);
  });

  for (const c of fixture.cases) {
    it(`${c.why}`, () => {
      const v = classifyOperatingScale(c.input);
      expect({ scale: v.scale, rule: v.rule }).toEqual(c.expect);
    });
  }

  it('every case produces a non-empty rationale', () => {
    for (const c of fixture.cases) {
      expect(classifyOperatingScale(c.input).rationale.length).toBeGreaterThan(10);
    }
  });
});
