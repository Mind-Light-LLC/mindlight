import { describe, expect, it } from 'vitest';
import {
  buildAttribution,
  confidenceToLadderFloor,
  deriveVerificationLevel,
  levelRank,
  validateAttribution,
  type SourceKind,
} from './provenance';

describe('confidenceToLadderFloor', () => {
  it('maps each source to its floor', () => {
    expect(confidenceToLadderFloor('self_attested')).toBe('L0');
    expect(confidenceToLadderFloor('website_crawl')).toBe('L1');
    expect(confidenceToLadderFloor('phil_suggestion')).toBe('L1');
    expect(confidenceToLadderFloor('cross_source')).toBe('L2');
    expect(confidenceToLadderFloor('irs_990')).toBe('L3');
    expect(confidenceToLadderFloor('irs_bmf')).toBe('L3');
    expect(confidenceToLadderFloor('candid')).toBe('L3');
    expect(confidenceToLadderFloor('controlled_capture')).toBe('L3');
    expect(confidenceToLadderFloor('independent_eval')).toBe('L4');
  });
});

describe('deriveVerificationLevel — honest framing', () => {
  it('self_attested derives L0 even at high confidence', () => {
    expect(
      deriveVerificationLevel({
        source: 'self_attested',
        evidence: 'we help people',
        source_confidence: 'high',
      }),
    ).toBe('L0');
  });

  it('document-backed source with a verbatim span derives L1', () => {
    expect(
      deriveVerificationLevel({
        source: 'website_crawl',
        evidence: 'Our mission is to feed families.',
        source_confidence: 'medium',
      }),
    ).toBe('L1');
  });

  it('document-backed source without a span (null or whitespace) falls to L0', () => {
    expect(
      deriveVerificationLevel({
        source: 'website_crawl',
        evidence: null,
        source_confidence: 'high',
      }),
    ).toBe('L0');
    expect(
      deriveVerificationLevel({
        source: 'phil_suggestion',
        evidence: '   ',
        source_confidence: 'high',
      }),
    ).toBe('L0');
  });

  it('cross_source -> L2, third-party -> L3, independent_eval -> L4', () => {
    expect(
      deriveVerificationLevel({
        source: 'cross_source',
        evidence: null,
        source_confidence: 'high',
      }),
    ).toBe('L2');
    expect(
      deriveVerificationLevel({ source: 'irs_990', evidence: null, source_confidence: 'low' }),
    ).toBe('L3');
    expect(
      deriveVerificationLevel({
        source: 'independent_eval',
        evidence: null,
        source_confidence: 'high',
      }),
    ).toBe('L4');
  });

  it('low confidence does not lower a third-party source below its floor', () => {
    expect(
      deriveVerificationLevel({ source: 'candid', evidence: null, source_confidence: 'low' }),
    ).toBe('L3');
  });

  it('unknown source fails safe to L0 and does not throw', () => {
    const unknownSource = 'totally_made_up' as unknown as SourceKind;
    expect(confidenceToLadderFloor(unknownSource)).toBe('L0');
    expect(
      deriveVerificationLevel({
        source: unknownSource,
        evidence: 'whatever',
        source_confidence: 'high',
      }),
    ).toBe('L0');
  });
});

describe('levelRank', () => {
  it('is ordinal low to high', () => {
    expect(levelRank('L0')).toBe(0);
    expect(levelRank('L4')).toBe(4);
    expect(levelRank('L1') < levelRank('L3')).toBe(true);
  });
});

describe('buildAttribution', () => {
  it('fills defaults and derives the level for a self-claim', () => {
    const a = buildAttribution({ source: 'self_attested', source_ref: 'admin:abc' });
    expect(a.source).toBe('self_attested');
    expect(a.source_ref).toBe('admin:abc');
    expect(a.source_confidence).toBe('low');
    expect(a.evidence).toBeNull();
    expect(a.verification_level).toBe('L0');
    expect(Number.isFinite(Date.parse(a.ingested_at))).toBe(true);
  });

  it('derives L1 for a document-backed span and keeps a supplied timestamp', () => {
    const a = buildAttribution({
      source: 'website_crawl',
      source_ref: 'https://example.org',
      evidence: 'Our mission is to feed families.',
      ingested_at: '2026-05-23T12:00:00.000Z',
    });
    expect(a.verification_level).toBe('L1');
    expect(a.source_confidence).toBe('medium');
    expect(a.ingested_at).toBe('2026-05-23T12:00:00.000Z');
  });

  it('a high-confidence self-claim still derives L0', () => {
    const a = buildAttribution({
      source: 'self_attested',
      source_ref: 'admin:1',
      source_confidence: 'high',
      evidence: 'trust me',
    });
    expect(a.verification_level).toBe('L0');
  });
});

describe('validateAttribution', () => {
  it('accepts a well-formed record', () => {
    const result = validateAttribution({
      source: 'irs_990',
      source_ref: '2024:EIN-12-3456789',
      source_confidence: 'high',
      ingested_at: '2026-05-23T12:00:00.000Z',
      evidence: null,
      verification_level: 'L3',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.source).toBe('irs_990');
  });

  it('accepts a record missing verification_level (legacy row)', () => {
    const result = validateAttribution({
      source: 'candid',
      source_ref: 'candid:rec_1',
      source_confidence: 'medium',
      ingested_at: '2026-05-23T12:00:00.000Z',
      evidence: null,
    });
    expect(result.ok).toBe(true);
  });

  it('rejects an unknown source', () => {
    const result = validateAttribution({
      source: 'made_up',
      source_ref: 'x',
      source_confidence: 'high',
      ingested_at: '2026-05-23T12:00:00.000Z',
      evidence: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((e) => e.includes('source'))).toBe(true);
  });

  it('rejects a non-ISO ingested_at', () => {
    const result = validateAttribution({
      source: 'candid',
      source_ref: 'candid:rec_1',
      source_confidence: 'medium',
      ingested_at: 'last tuesday',
      evidence: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((e) => e.includes('ingested_at'))).toBe(true);
  });

  it('rejects non-object input without throwing', () => {
    expect(validateAttribution(null).ok).toBe(false);
    expect(validateAttribution('nope').ok).toBe(false);
    expect(validateAttribution(42).ok).toBe(false);
  });

  it('rejects a bad verification_level', () => {
    const result = validateAttribution({
      source: 'candid',
      source_ref: 'candid:rec_1',
      source_confidence: 'medium',
      ingested_at: '2026-05-23T12:00:00.000Z',
      evidence: null,
      verification_level: 'L9',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.some((e) => e.includes('verification_level'))).toBe(true);
  });
});
