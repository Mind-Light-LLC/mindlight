import { describe, it, expect } from 'vitest';
import {
  asProvidedOrInferred,
  rowToMemoryAssertion,
  type PhilMemoryEntryRow,
} from './memoryAssertion';

/**
 * Contract tests for the Memory Assertion (build-plan 4.1).
 * Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 3.
 */

function baseRow(overrides: Partial<PhilMemoryEntryRow> = {}): PhilMemoryEntryRow {
  return {
    access_count: 0,
    approved_by: null,
    assistant_key: 'phil',
    confidence: 0.9,
    content: 'Serves transition-age foster youth (16-24) in Los Angeles County.',
    content_bytes: 64,
    content_hash: 'a'.repeat(64),
    conversation_id: null,
    created_at: '2026-01-01T00:00:00Z',
    domain_tags: [],
    entity_version: 1,
    expires_at: null,
    fingerprint: 'serves transition-age foster youth (16-24) in los angeles county.',
    id: '11111111-1111-1111-1111-111111111111',
    last_accessed_at: null,
    memory_type: 'semantic',
    nonprofit_id: 'np_123',
    observed_at: '2026-06-10T00:00:00Z',
    pinned: false,
    profile_id: null,
    provided_or_inferred: 'provided',
    public_shareable: false,
    recorded_at: '2026-06-10T00:00:01Z',
    scope: 'nonprofit',
    source_asset_id: null,
    source_refs: [],
    status: 'approved',
    structured_payload: { primary_population: 'transition-age foster youth' },
    supersedes_id: null,
    task_id: null,
    team_member_id: null,
    updated_at: '2026-06-10T00:00:01Z',
    valid_from: '2026-01-01T00:00:00Z',
    valid_to: null,
    visibility: 'team',
    ...overrides,
  } as PhilMemoryEntryRow;
}

describe('asProvidedOrInferred', () => {
  it('passes through the two valid labels', () => {
    expect(asProvidedOrInferred('provided')).toBe('provided');
    expect(asProvidedOrInferred('inferred')).toBe('inferred');
  });

  it('narrows anything else to null (an unlabelled assertion)', () => {
    expect(asProvidedOrInferred(null)).toBeNull();
    expect(asProvidedOrInferred(undefined)).toBeNull();
    expect(asProvidedOrInferred('')).toBeNull();
    expect(asProvidedOrInferred('PROVIDED')).toBeNull();
    expect(asProvidedOrInferred('guessed')).toBeNull();
  });
});

describe('rowToMemoryAssertion', () => {
  it('maps the hardened row into the section-3 assertion shape', () => {
    const a = rowToMemoryAssertion(baseRow());

    expect(a.id).toBe('11111111-1111-1111-1111-111111111111');
    expect(a.memoryType).toBe('semantic');
    expect(a.content).toContain('foster youth');
    expect(a.visibility).toBe('team');

    expect(a.subject).toEqual({
      scope: 'nonprofit',
      nonprofitId: 'np_123',
      userId: null,
      field: null,
    });

    expect(a.verification.confidence).toBe(0.9);
    expect(a.lifecycle).toEqual({
      status: 'approved',
      supersedes: null,
      pinned: false,
      expiresAt: null,
    });
  });

  it('carries the bi-temporal window and the content hash through', () => {
    const a = rowToMemoryAssertion(baseRow());
    expect(a.temporal).toEqual({
      validFrom: '2026-01-01T00:00:00Z',
      validTo: null,
      observedAt: '2026-06-10T00:00:00Z',
      recordedAt: '2026-06-10T00:00:01Z',
    });
    expect(a.integrity.contentHash).toBe('a'.repeat(64));
  });

  it('surfaces the provided/inferred label (the GDPR + trust pivot)', () => {
    expect(
      rowToMemoryAssertion(baseRow({ provided_or_inferred: 'provided' })).provenance
        .providedOrInferred,
    ).toBe('provided');
    expect(
      rowToMemoryAssertion(baseRow({ provided_or_inferred: 'inferred' })).provenance
        .providedOrInferred,
    ).toBe('inferred');
    // An unlabelled row maps to null (a visible "writer did not label this" gap), never a guess.
    expect(
      rowToMemoryAssertion(baseRow({ provided_or_inferred: null })).provenance.providedOrInferred,
    ).toBeNull();
  });

  it('derives source + evidence ids from the source_refs ref array', () => {
    const a = rowToMemoryAssertion(
      baseRow({
        source_refs: [
          { source: 'phil-api.memory-consolidate', eventId: 'evt_1' },
          { id: 'evt_2' },
          { ref: 'evt_3' },
          { note: 'no id here' },
        ],
        approved_by: 'profile_admin_1',
      }),
    );
    expect(a.provenance.source).toBe('phil-api.memory-consolidate');
    expect(a.provenance.evidence).toEqual(['evt_1', 'evt_2', 'evt_3']);
    expect(a.provenance.actor).toBe('profile_admin_1');
  });

  it('tolerates a non-array source_refs (object/null) without throwing', () => {
    const a = rowToMemoryAssertion(
      baseRow({ source_refs: { legacy: true } as PhilMemoryEntryRow['source_refs'] }),
    );
    expect(a.provenance.source).toBeNull();
    expect(a.provenance.evidence).toEqual([]);
  });

  it('maps an agent-scoped row (profile_id -> subject.userId)', () => {
    const a = rowToMemoryAssertion(
      baseRow({ scope: 'assistant', profile_id: 'user_42', memory_type: 'episodic' }),
    );
    expect(a.subject.scope).toBe('assistant');
    expect(a.subject.userId).toBe('user_42');
    expect(a.memoryType).toBe('episodic');
  });
});
