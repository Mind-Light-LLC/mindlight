import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFileEvidence } from './workspaceFileEvidence';
import { getWorkspaceFileEvidence } from './workspaceFileEvidence';

const state = vi.hoisted(() => ({
  calls: [] as Array<{ table: string; filters: Array<[string, unknown]> }>,
  file: {
    id: '11111111-1111-4111-8111-111111111111',
    nonprofit_id: 'org-a',
    updated_at: '2026-09-10T10:00:00Z',
  } as Record<string, unknown> | null,
  extraction: null as Record<string, unknown> | null,
  error: null as { message: string } | null,
}));
vi.mock('../client', () => ({
  api: {
    supabase: {
      from: (table: string) => {
        const call = { table, filters: [] as Array<[string, unknown]> };
        state.calls.push(call);
        const query = {
          select: () => query,
          eq: (key: string, value: unknown) => {
            call.filters.push([key, value]);
            return query;
          },
          is: (key: string, value: unknown) => {
            call.filters.push([key, value]);
            return query;
          },
          maybeSingle: () =>
            Promise.resolve({
              data: table === 'workspace_files' ? state.file : state.extraction,
              error: state.error,
            }),
        };
        return query;
      },
    },
  },
}));

const revision = 'sha256:' + 'a'.repeat(64);
const row = () => ({
  workspace_file_id: '11111111-1111-4111-8111-111111111111',
  nonprofit_id: 'org-a',
  status: 'succeeded',
  extraction_tier: 'pdf',
  extracted_text: 'The award is $50,000. The target is 100 participants.',
  updated_at: '2026-09-11T10:00:00Z',
  truncated: false,
  derived: {
    sourceRevision: revision,
    extraction: { version: 1, tier: 'pdf', truncated: false, derivationTruncated: true },
    facts: [
      {
        fact: 'The award is $50,000.',
        evidenceQuote: 'The award is $50,000.',
        reviewStatus: 'approved',
        sourceRevision: revision,
        evidenceStatus: 'located',
        sourceLocations: [{ kind: 'pdf_page', page: 3 }],
      },
    ],
  },
});
beforeEach(() => {
  state.calls = [];
  state.file = {
    id: '11111111-1111-4111-8111-111111111111',
    nonprofit_id: 'org-a',
    updated_at: '2026-09-10T10:00:00Z',
  };
  state.extraction = row();
  state.error = null;
});

describe('file evidence interpretation', () => {
  it('keeps located extraction proposed and exposes partial derivation', () => {
    const evidence = parseFileEvidence(row());
    expect(evidence?.facts[0]).toMatchObject({ reviewStatus: 'proposed', locations: ['Page 3'] });
    expect(evidence?.sourceRevision).toBe(revision);
    expect(evidence?.derivationTruncated).toBe(true);
  });
  it('does not pass a quote that the source never contained', () => {
    const source = row();
    source.derived.facts[0].evidenceQuote = 'Cash received was $50,000.';
    expect(parseFileEvidence(source)?.facts).toEqual([]);
  });
  it('rejects fabricated locations and mismatched source revisions', () => {
    const source = row();
    source.derived.facts[0].sourceRevision = 'sha256:' + 'b'.repeat(64);
    source.derived.facts[0].sourceLocations[0].page = -1;
    expect(parseFileEvidence(source)?.facts[0]).toMatchObject({
      locations: [],
      evidenceStatus: 'unlocated',
    });
  });
  it('exposes an unreadable file without invented facts', () => {
    expect(parseFileEvidence({ ...row(), status: 'failed', derived: null })?.facts).toEqual([]);
  });
  it('retains older quoted evidence with an explicit unknown location', () => {
    const source = {
      ...row(),
      derived: {
        facts: [
          {
            fact: 'A target of 100 participants.',
            evidenceQuote: 'The target is 100 participants.',
          },
        ],
      },
    };
    expect(parseFileEvidence(source)?.facts[0]).toMatchObject({
      locations: [],
      evidenceStatus: 'unlocated',
      reviewStatus: 'proposed',
    });
  });
  it('marks a newer file record for review instead of hiding its history', () => {
    expect(parseFileEvidence(row(), '2026-09-12T10:00:00Z')?.needsRefresh).toBe(true);
  });
});

describe('scoped file evidence read', () => {
  it('requires both file and organization before reading anything', async () => {
    expect((await getWorkspaceFileEvidence('', 'file')).error).not.toBeNull();
    expect(state.calls).toEqual([]);
  });
  it('filters both tables by organization and excludes deleted evidence', async () => {
    const result = await getWorkspaceFileEvidence('org-a', '11111111-1111-4111-8111-111111111111');
    expect(result.error).toBeNull();
    expect(result.data?.facts).toHaveLength(1);
    for (const call of state.calls) {
      expect(call.filters).toContainEqual(['nonprofit_id', 'org-a']);
      expect(call.filters).toContainEqual(['deleted_at', null]);
    }
  });
  it('never loads an extraction when its file is inaccessible', async () => {
    state.file = null;
    expect(
      (await getWorkspaceFileEvidence('org-a', '11111111-1111-4111-8111-111111111111')).data,
    ).toBeNull();
    expect(state.calls.map((call) => call.table)).toEqual(['workspace_files']);
  });
  it('rejects foreign returned rows even if a boundary is misconfigured', async () => {
    state.extraction = { ...row(), nonprofit_id: 'org-b' };
    const result = await getWorkspaceFileEvidence('org-a', '11111111-1111-4111-8111-111111111111');
    expect(result.data).toBeNull();
    expect(result.error).not.toBeNull();
  });
  it('returns a visible failure without exposing database diagnostics', async () => {
    state.error = { message: 'internal SQL diagnostics' };
    const result = await getWorkspaceFileEvidence('org-a', '11111111-1111-4111-8111-111111111111');
    expect(result.error?.message).toBe('Could not load source evidence.');
    expect(result.data).toBeNull();
  });
});
