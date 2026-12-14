/**
 * Tests for the memory export `@api` domain (build-plan 4.7): the fetch + org-scoping over the pure
 * serializer. Verifies that reads are scoped to the org (`.eq('nonprofit_id', ...)` on BOTH durable tables,
 * RLS underneath), that only live field-fact winners are read (`.is('valid_to', null)`), that the bundle
 * is produced from what the (RLS-scoped) client returns, that the scope flows through, and that a read
 * error short-circuits without partial output.
 *
 * The supabase client is mocked with a chainable builder that records the table and `.eq()` calls, so the
 * org-scoping is asserted directly. No real network.
 */

import { describe, expect, it, beforeEach, vi } from 'vitest';

type EqCall = [string, string];

const state: {
  table: string | null;
  selects: string[];
  eqCalls: EqCall[];
  isCalls: Array<[string, null]>;
  rowsByTable: Record<string, unknown[]>;
  errorByTable: Record<string, { message: string } | null>;
} = {
  table: null,
  selects: [],
  eqCalls: [],
  isCalls: [],
  rowsByTable: {},
  errorByTable: {},
};

vi.mock('@api/client', () => {
  function makeBuilder(table: string) {
    const result = {
      data: state.rowsByTable[table] ?? [],
      error: state.errorByTable[table] ?? null,
    };
    const builder = {
      select: (columns: string) => {
        state.selects.push(columns);
        return builder;
      },
      eq: (column: string, value: string) => {
        state.eqCalls.push([column, value]);
        return builder;
      },
      is: (column: string, value: null) => {
        state.isCalls.push([column, value]);
        return builder;
      },
      // `.order()` is the terminal awaited call in both reads.
      order: () => Promise.resolve(result),
    };
    return builder;
  }
  return {
    default: {
      supabase: {
        from: (table: string) => {
          state.table = table;
          return makeBuilder(table);
        },
      },
    },
  };
});

// Import the module under test AFTER vi.mock.
import { exportMemoryBundle, memoryExportApi } from './memoryExport';

const NONPROFIT_ID = 'np-scope-1';
const GENERATED_AT = '2026-06-18T12:00:00.000Z';

function fullEntryRow(id: string, providedOrInferred: 'provided' | 'inferred') {
  return {
    access_count: 0,
    approved_by: null,
    assistant_key: null,
    confidence: 0.8,
    content: `entry ${id}`,
    content_bytes: 0,
    conversation_id: null,
    created_at: '2026-06-10T00:00:00.000Z',
    domain_tags: [],
    entity_version: 1,
    expires_at: null,
    fingerprint: null,
    id,
    last_accessed_at: null,
    memory_type: 'semantic',
    nonprofit_id: NONPROFIT_ID,
    pinned: false,
    profile_id: null,
    public_shareable: false,
    scope: 'nonprofit',
    source_asset_id: null,
    source_refs: [],
    status: 'approved',
    structured_payload: {},
    supersedes_id: null,
    task_id: null,
    content_hash: 'hash-' + id,
    observed_at: '2026-06-10T00:00:00.000Z',
    provided_or_inferred: providedOrInferred,
    recorded_at: '2026-06-10T00:00:00.000Z',
    team_member_id: null,
    updated_at: '2026-06-10T00:00:00.000Z',
    valid_from: '2026-01-01T00:00:00.000Z',
    valid_to: null,
    visibility: 'team',
  };
}

function fieldFactRow(id: string) {
  return {
    id,
    nonprofit_id: NONPROFIT_ID,
    field_key: 'mission.primary_population',
    value: 'foster youth',
    value_structured: {},
    provenance: { source: 'irs_990' },
    verification_level: 'L3',
    provided_or_inferred: 'provided',
    confidence: 0.9,
    valid_from: '2026-01-01T00:00:00.000Z',
    valid_to: null,
    observed_at: '2026-06-10T00:00:00.000Z',
    recorded_at: '2026-06-10T00:00:00.000Z',
    content_hash: 'fact-hash-' + id,
  };
}

beforeEach(() => {
  state.table = null;
  state.selects = [];
  state.eqCalls = [];
  state.isCalls = [];
  state.rowsByTable = {};
  state.errorByTable = {};
});

describe('memoryExportApi.exportMemoryBundle', () => {
  it('scopes BOTH durable reads to the org and reads only live field-fact winners', async () => {
    state.rowsByTable = {
      phil_memory_entries: [fullEntryRow('mem-1', 'provided')],
      nonprofit_field_facts: [fieldFactRow('fact-1')],
    };

    const { data, error } = await exportMemoryBundle({
      nonprofitId: NONPROFIT_ID,
      generatedAt: GENERATED_AT,
    });

    expect(error).toBeNull();
    expect(data).not.toBeNull();

    // Org scope enforced on both tables (RLS underneath; the .eq is the explicit scope).
    expect(state.eqCalls).toContainEqual(['nonprofit_id', NONPROFIT_ID]);
    expect(state.eqCalls.filter(([c]) => c === 'nonprofit_id')).toHaveLength(2);
    // Live winners only on the field-fact read.
    expect(state.isCalls).toContainEqual(['valid_to', null]);
  });

  it('produces a JSON-LD bundle from the rows the (RLS-scoped) client returns', async () => {
    state.rowsByTable = {
      phil_memory_entries: [fullEntryRow('mem-1', 'provided')],
      nonprofit_field_facts: [fieldFactRow('fact-1')],
    };

    const { data } = await exportMemoryBundle({
      nonprofitId: NONPROFIT_ID,
      generatedAt: GENERATED_AT,
    });

    expect(data?.owner).toBe('did:web:mindlight.studio:org:np-scope-1');
    expect(data?.generatedAt).toBe(GENERATED_AT);
    expect(data?.summary.memoryCount).toBe(2);
    expect(data?.memories.map((m) => m.id)).toEqual([
      'urn:mindlight:mem:mem-1',
      'urn:mindlight:mem:fact-1',
    ]);
  });

  it('passes the GDPR provided-only scope through to the serializer', async () => {
    state.rowsByTable = {
      phil_memory_entries: [
        fullEntryRow('mem-provided', 'provided'),
        fullEntryRow('mem-inferred', 'inferred'),
      ],
      nonprofit_field_facts: [],
    };

    const { data } = await exportMemoryBundle({
      nonprofitId: NONPROFIT_ID,
      scope: 'provided',
      generatedAt: GENERATED_AT,
    });

    expect(data?.scope).toBe('provided');
    expect(data?.memories.map((m) => m.id)).toEqual(['urn:mindlight:mem:mem-provided']);
  });

  it('returns an error without querying when nonprofitId is empty', async () => {
    const { data, error } = await exportMemoryBundle({
      nonprofitId: '',
      generatedAt: GENERATED_AT,
    });
    expect(data).toBeNull();
    expect(error).toBeInstanceOf(Error);
    expect(state.table).toBeNull();
  });

  it('short-circuits to an error if the memory-entries read fails', async () => {
    state.rowsByTable = { phil_memory_entries: [], nonprofit_field_facts: [] };
    state.errorByTable = { phil_memory_entries: { message: 'rls denied' } };

    const { data, error } = await exportMemoryBundle({
      nonprofitId: NONPROFIT_ID,
      generatedAt: GENERATED_AT,
    });

    expect(data).toBeNull();
    expect(error).toEqual({ message: 'rls denied' });
  });

  it('short-circuits to an error if the field-facts read fails', async () => {
    state.rowsByTable = { phil_memory_entries: [], nonprofit_field_facts: [] };
    state.errorByTable = { nonprofit_field_facts: { message: 'rls denied' } };

    const { data, error } = await exportMemoryBundle({
      nonprofitId: NONPROFIT_ID,
      generatedAt: GENERATED_AT,
    });

    expect(data).toBeNull();
    expect(error).toEqual({ message: 'rls denied' });
  });

  it('exposes exportMemoryBundle on the api object', () => {
    expect(memoryExportApi.exportMemoryBundle).toBe(exportMemoryBundle);
  });
});
