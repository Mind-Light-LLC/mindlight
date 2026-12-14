/**
 * Tests for the JSON-LD Memory Bundle serializer (build-plan 4.7), the pure core of the owner export.
 *
 * Covers (per the slice spec): the exact section-7 bundle shape (the `@context`, MemoryAssertion records,
 * bi-temporal + provenance + content_hash mapping, `integrity.proof` omitted); the GDPR Art.20 provided-only
 * subset filter vs the full owner bundle (inferred marked); determinism; empty input; and a field fact with
 * a null value. No network, no wall-clock (the build instant is injected).
 */

import { describe, expect, it } from 'vitest';
import {
  MEMORY_BUNDLE_CONTEXT,
  orgDid,
  serializeMemoryBundle,
  type FieldFactExportRow,
} from './memoryBundle';
import type { PhilMemoryEntryRow } from './memoryAssertion';

const NONPROFIT_ID = 'np-test-1';
const GENERATED_AT = '2026-06-18T12:00:00.000Z';

/** A fully formed `phil_memory_entries` row with sensible defaults; override per test. */
function makeEntry(overrides: Partial<PhilMemoryEntryRow> = {}): PhilMemoryEntryRow {
  return {
    access_count: 0,
    approved_by: null,
    assistant_key: null,
    confidence: 0.9,
    content: 'Serves transition-age foster youth (16-24) in Los Angeles County.',
    content_bytes: 0,
    conversation_id: null,
    created_at: '2026-06-10T00:00:01.000Z',
    domain_tags: [],
    entity_version: 1,
    expires_at: null,
    fingerprint: null,
    id: 'mem-1',
    last_accessed_at: null,
    memory_type: 'semantic',
    nonprofit_id: NONPROFIT_ID,
    pinned: false,
    profile_id: null,
    public_shareable: false,
    scope: 'nonprofit',
    source_asset_id: null,
    source_refs: [{ source: 'admin_edit', eventId: 'evt-1' }],
    status: 'approved',
    structured_payload: { primary_population: 'transition-age foster youth' },
    supersedes_id: null,
    task_id: null,
    content_hash: 'a1b2c3',
    observed_at: '2026-06-10T00:00:00.000Z',
    provided_or_inferred: 'provided',
    recorded_at: '2026-06-10T00:00:01.000Z',
    team_member_id: null,
    updated_at: '2026-06-10T00:00:01.000Z',
    valid_from: '2026-01-01T00:00:00.000Z',
    valid_to: null,
    visibility: 'team',
    ...overrides,
  };
}

/** A fully formed `nonprofit_field_facts` export row with sensible defaults; override per test. */
function makeFieldFact(overrides: Partial<FieldFactExportRow> = {}): FieldFactExportRow {
  return {
    id: 'fact-1',
    nonprofit_id: NONPROFIT_ID,
    field_key: 'mission.primary_population',
    value: 'transition-age foster youth',
    value_structured: { ageRange: '16-24' },
    provenance: { source: 'irs_990' },
    verification_level: 'L3',
    provided_or_inferred: 'provided',
    confidence: 0.95,
    valid_from: '2026-01-01T00:00:00.000Z',
    valid_to: null,
    observed_at: '2026-06-10T00:00:00.000Z',
    recorded_at: '2026-06-10T00:00:01.000Z',
    content_hash: 'f00dca',
    ...overrides,
  };
}

describe('serializeMemoryBundle', () => {
  it('emits the section-7 envelope: @context, type, owner DID, scope, generatedAt, version', () => {
    const bundle = serializeMemoryBundle(
      { nonprofitId: NONPROFIT_ID, memoryEntries: [], fieldFacts: [] },
      { generatedAt: GENERATED_AT },
    );

    expect(bundle['@context']).toEqual([
      'https://www.w3.org/ns/credentials/v2',
      'https://mindlight.studio/ns/memory/v1',
    ]);
    expect(bundle['@context']).toBe(MEMORY_BUNDLE_CONTEXT);
    expect(bundle.type).toBe('MemoryBundle');
    expect(bundle.owner).toBe(orgDid(NONPROFIT_ID));
    expect(bundle.owner).toBe('did:web:mindlight.studio:org:np-test-1');
    expect(bundle.scope).toBe('full');
    expect(bundle.generatedAt).toBe(GENERATED_AT);
    expect(bundle.bundleVersion).toBe(1);
    expect(bundle.memories).toEqual([]);
    expect(bundle.summary).toEqual({
      memoryCount: 0,
      assertionCount: 0,
      fieldFactCount: 0,
      providedCount: 0,
      inferredCount: 0,
    });
  });

  it('maps a phil_memory_entries row to a MemoryAssertion document (subject, content, structured)', () => {
    const bundle = serializeMemoryBundle(
      { nonprofitId: NONPROFIT_ID, memoryEntries: [makeEntry()], fieldFacts: [] },
      { generatedAt: GENERATED_AT },
    );

    expect(bundle.memories).toHaveLength(1);
    const doc = bundle.memories[0];
    expect(doc.type).toBe('MemoryAssertion');
    expect(doc.id).toBe('urn:mindlight:mem:mem-1');
    expect(doc.subject).toEqual({
      scope: 'nonprofit',
      nonprofitId: NONPROFIT_ID,
      userId: null,
      field: null,
    });
    expect(doc.memoryType).toBe('semantic');
    expect(doc.content).toBe('Serves transition-age foster youth (16-24) in Los Angeles County.');
    expect(doc.structured).toEqual({ primary_population: 'transition-age foster youth' });
    expect(doc.visibility).toBe('team');
  });

  it('maps bi-temporal, provenance, verification, and lifecycle from the row', () => {
    const bundle = serializeMemoryBundle(
      { nonprofitId: NONPROFIT_ID, memoryEntries: [makeEntry()], fieldFacts: [] },
      { generatedAt: GENERATED_AT },
    );
    const doc = bundle.memories[0];

    expect(doc.temporal).toEqual({
      validFrom: '2026-01-01T00:00:00.000Z',
      validTo: null,
      observedAt: '2026-06-10T00:00:00.000Z',
      recordedAt: '2026-06-10T00:00:01.000Z',
    });
    expect(doc.provenance).toEqual({
      source: 'admin_edit',
      method: null,
      providedOrInferred: 'provided',
      evidence: ['evt-1'],
      actor: null,
    });
    expect(doc.verification).toEqual({ level: null, confidence: 0.9 });
    expect(doc.lifecycle).toEqual({
      status: 'approved',
      supersedes: null,
      pinned: false,
      expiresAt: null,
    });
  });

  it('carries the stored content_hash and OMITS integrity.proof (signatures deferred to 4.8)', () => {
    const bundle = serializeMemoryBundle(
      { nonprofitId: NONPROFIT_ID, memoryEntries: [makeEntry()], fieldFacts: [] },
      { generatedAt: GENERATED_AT },
    );
    const doc = bundle.memories[0];

    expect(doc.integrity).toEqual({ contentHash: 'a1b2c3' });
    expect('proof' in doc.integrity).toBe(false);
  });

  it('emits contentHash null when the row never stored a hash (never fabricates one)', () => {
    const bundle = serializeMemoryBundle(
      {
        nonprofitId: NONPROFIT_ID,
        memoryEntries: [makeEntry({ content_hash: null })],
        fieldFacts: [],
      },
      { generatedAt: GENERATED_AT },
    );
    expect(bundle.memories[0].integrity).toEqual({ contentHash: null });
  });

  it('maps a nonprofit_field_facts row to a semantic MemoryAssertion with the field as subject', () => {
    const bundle = serializeMemoryBundle(
      { nonprofitId: NONPROFIT_ID, memoryEntries: [], fieldFacts: [makeFieldFact()] },
      { generatedAt: GENERATED_AT },
    );

    expect(bundle.memories).toHaveLength(1);
    const doc = bundle.memories[0];
    expect(doc.id).toBe('urn:mindlight:mem:fact-1');
    expect(doc.memoryType).toBe('semantic');
    expect(doc.subject).toEqual({
      scope: 'nonprofit',
      nonprofitId: NONPROFIT_ID,
      userId: null,
      field: 'mission.primary_population',
    });
    expect(doc.content).toBe('transition-age foster youth');
    expect(doc.structured).toEqual({ ageRange: '16-24' });
    expect(doc.provenance.source).toBe('irs_990');
    expect(doc.provenance.providedOrInferred).toBe('provided');
    expect(doc.verification).toEqual({ level: 'L3', confidence: 0.95 });
    expect(doc.integrity).toEqual({ contentHash: 'f00dca' });
    expect(doc.lifecycle.status).toBe('active');
  });

  it('handles a field fact with a null value (emits empty content, keeps the record)', () => {
    const bundle = serializeMemoryBundle(
      {
        nonprofitId: NONPROFIT_ID,
        memoryEntries: [],
        fieldFacts: [makeFieldFact({ value: null })],
      },
      { generatedAt: GENERATED_AT },
    );
    expect(bundle.memories).toHaveLength(1);
    expect(bundle.memories[0].content).toBe('');
  });

  it('marks a superseded field fact (valid_to set) as lifecycle status superseded', () => {
    const bundle = serializeMemoryBundle(
      {
        nonprofitId: NONPROFIT_ID,
        memoryEntries: [],
        fieldFacts: [makeFieldFact({ valid_to: '2026-06-15T00:00:00.000Z' })],
      },
      { generatedAt: GENERATED_AT },
    );
    expect(bundle.memories[0].lifecycle.status).toBe('superseded');
    expect(bundle.memories[0].temporal.validTo).toBe('2026-06-15T00:00:00.000Z');
  });

  it('emits assertions first then field facts, each in input order (deterministic ordering)', () => {
    const bundle = serializeMemoryBundle(
      {
        nonprofitId: NONPROFIT_ID,
        memoryEntries: [makeEntry({ id: 'mem-a' }), makeEntry({ id: 'mem-b' })],
        fieldFacts: [makeFieldFact({ id: 'fact-a' }), makeFieldFact({ id: 'fact-b' })],
      },
      { generatedAt: GENERATED_AT },
    );
    expect(bundle.memories.map((m) => m.id)).toEqual([
      'urn:mindlight:mem:mem-a',
      'urn:mindlight:mem:mem-b',
      'urn:mindlight:mem:fact-a',
      'urn:mindlight:mem:fact-b',
    ]);
  });

  describe('scope: full owner bundle vs GDPR Art.20 provided-only subset', () => {
    const input = {
      nonprofitId: NONPROFIT_ID,
      memoryEntries: [
        makeEntry({ id: 'mem-provided', provided_or_inferred: 'provided' }),
        makeEntry({ id: 'mem-inferred', provided_or_inferred: 'inferred' }),
      ],
      fieldFacts: [
        makeFieldFact({ id: 'fact-provided', provided_or_inferred: 'provided' }),
        makeFieldFact({ id: 'fact-inferred', provided_or_inferred: 'inferred' }),
      ],
    };

    it('full (default): includes both provided and inferred, inferred clearly marked', () => {
      const bundle = serializeMemoryBundle(input, { generatedAt: GENERATED_AT });
      expect(bundle.scope).toBe('full');
      expect(bundle.memories.map((m) => m.id)).toEqual([
        'urn:mindlight:mem:mem-provided',
        'urn:mindlight:mem:mem-inferred',
        'urn:mindlight:mem:fact-provided',
        'urn:mindlight:mem:fact-inferred',
      ]);
      const inferred = bundle.memories.filter(
        (m) => m.provenance.providedOrInferred === 'inferred',
      );
      expect(inferred.map((m) => m.id)).toEqual([
        'urn:mindlight:mem:mem-inferred',
        'urn:mindlight:mem:fact-inferred',
      ]);
      expect(bundle.summary).toEqual({
        memoryCount: 4,
        assertionCount: 2,
        fieldFactCount: 2,
        providedCount: 2,
        inferredCount: 2,
      });
    });

    it('provided: excludes every inferred record (the portable subset)', () => {
      const bundle = serializeMemoryBundle(input, { generatedAt: GENERATED_AT, scope: 'provided' });
      expect(bundle.scope).toBe('provided');
      expect(bundle.memories.map((m) => m.id)).toEqual([
        'urn:mindlight:mem:mem-provided',
        'urn:mindlight:mem:fact-provided',
      ]);
      expect(bundle.memories.every((m) => m.provenance.providedOrInferred === 'provided')).toBe(
        true,
      );
      expect(bundle.summary).toEqual({
        memoryCount: 2,
        assertionCount: 1,
        fieldFactCount: 1,
        providedCount: 2,
        inferredCount: 0,
      });
    });

    it('treats an unlabelled (null) entry as inferred, so the provided subset excludes it', () => {
      const bundle = serializeMemoryBundle(
        {
          nonprofitId: NONPROFIT_ID,
          memoryEntries: [makeEntry({ id: 'mem-null', provided_or_inferred: null })],
          fieldFacts: [],
        },
        { generatedAt: GENERATED_AT, scope: 'provided' },
      );
      expect(bundle.memories).toHaveLength(0);
      expect(bundle.summary.inferredCount).toBe(0);
      expect(bundle.summary.providedCount).toBe(0);
    });
  });

  it('is deterministic: same rows + same generatedAt produce a byte-identical bundle', () => {
    const input = {
      nonprofitId: NONPROFIT_ID,
      memoryEntries: [makeEntry()],
      fieldFacts: [makeFieldFact()],
    };
    const first = serializeMemoryBundle(input, { generatedAt: GENERATED_AT });
    const second = serializeMemoryBundle(input, { generatedAt: GENERATED_AT });
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it('does not mutate the caller input arrays', () => {
    const memoryEntries = [makeEntry()];
    const fieldFacts = [makeFieldFact()];
    serializeMemoryBundle(
      { nonprofitId: NONPROFIT_ID, memoryEntries, fieldFacts },
      {
        generatedAt: GENERATED_AT,
      },
    );
    expect(memoryEntries).toHaveLength(1);
    expect(fieldFacts).toHaveLength(1);
  });
});
