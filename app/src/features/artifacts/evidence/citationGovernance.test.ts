import { describe, expect, it } from 'vitest';
import { canReseal, isValidAttribution } from './citationGovernance';
import type { CitationVerdict } from './evidenceVerdict';

describe('canReseal', () => {
  it('REFUSES evidence-changed, which is the whole point', () => {
    // The text still states the old figure. Re-sealing would make the document
    // report as traceable to data that says something else, which is not a
    // weaker claim but a false one.
    const decision = canReseal('evidence-changed');
    expect(decision.allowed).toBe(false);
    expect(decision.remedy).toMatch(/update the sentence/i);
  });

  it('REFUSES unresolved, because there is nothing to seal against', () => {
    expect(canReseal('unresolved').allowed).toBe(false);
  });

  it('REFUSES traceable as a no-op, so the audit trail stays meaningful', () => {
    expect(canReseal('traceable').allowed).toBe(false);
  });

  it('ALLOWS edited, as an attributed human judgement', () => {
    const decision = canReseal('edited');
    expect(decision.allowed).toBe(true);
    // The copy must tell the person what they are asserting and that it is
    // recorded, or "allowed" becomes "silent".
    expect(decision.reason).toMatch(/judgement/i);
    expect(decision.reason).toMatch(/recorded/i);
  });

  it('ALLOWS unsealed, on the same footing as edited', () => {
    const decision = canReseal('unsealed');
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toMatch(/recorded/i);
  });

  it('gives every refusal a reason, and every refusal that has a fix a remedy', () => {
    for (const verdict of ['evidence-changed', 'unresolved'] as const) {
      const decision = canReseal(verdict);
      expect(decision.reason.length).toBeGreaterThan(0);
      expect(decision.remedy?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('permits exactly two verdicts, so widening is a visible diff', () => {
    const all: CitationVerdict[] = [
      'traceable',
      'edited',
      'evidence-changed',
      'unresolved',
      'unsealed',
    ];
    expect(all.filter((v) => canReseal(v).allowed).sort()).toEqual(['edited', 'unsealed']);
  });

  it('fails CLOSED on a verdict nobody wrote a rule for', () => {
    // A verdict added later must not inherit a permissive default.
    expect(canReseal('something-new' as CitationVerdict).allowed).toBe(false);
  });
});

describe('isValidAttribution', () => {
  it('requires a real user id', () => {
    expect(isValidAttribution({ userId: 'u1' })).toBe(true);
    expect(isValidAttribution({ userId: '   ' })).toBe(false);
    expect(isValidAttribution(null)).toBe(false);
    expect(isValidAttribution(undefined)).toBe(false);
  });
});
