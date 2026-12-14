import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BilateralArtifactKind,
  BilateralArtifactSnapshot,
  FreezeBilateralArtifactSnapshotInput,
} from './bilateralSnapshotTypes';

interface MockOutcome {
  data: unknown;
  error: { message: string } | null;
}

interface RecordedCall {
  table: string;
  op: 'select' | 'insert' | 'update';
  payload?: Record<string, unknown>;
  filters: Array<[string, unknown]>;
}

const queued = new Map<string, MockOutcome[]>();
const recordedCalls: RecordedCall[] = [];
let mockUserId: string | null = 'approver-ed-1';
let mockAuthError: { message: string } | null = null;

function enqueue(table: string, data: unknown, error: { message: string } | null = null): void {
  const list = queued.get(table) ?? [];
  list.push({ data, error });
  queued.set(table, list);
}

const dequeue = (table: string): MockOutcome =>
  queued.get(table)?.shift() ?? { data: null, error: null };

function createChain(table: string): Record<string, unknown> {
  const call: RecordedCall = { table, op: 'select', filters: [] };
  recordedCalls.push(call);
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    insert: (payload: Record<string, unknown>) => {
      call.op = 'insert';
      call.payload = payload;
      return chain;
    },
    update: (payload: Record<string, unknown>) => {
      call.op = 'update';
      call.payload = payload;
      return chain;
    },
    eq: (col: string, val: unknown) => {
      call.filters.push([`eq:${col}`, val]);
      return chain;
    },
    is: (col: string, val: unknown) => {
      call.filters.push([`is:${col}`, val]);
      return chain;
    },
    single: () => Promise.resolve(dequeue(table)),
    maybeSingle: () => Promise.resolve(dequeue(table)),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => createChain(table),
      auth: {
        getUser: () =>
          Promise.resolve({
            data: { user: mockUserId !== null ? { id: mockUserId } : null },
            error: mockAuthError,
          }),
      },
    },
  },
}));

const { computeBilateralSnapshotSha256 } = await import('./bilateralSnapshotHash');
const { SNAPSHOT_COLS, freezeBilateralArtifactSnapshot, requireSnapshotUserId, snapshotFail } =
  await import('./bilateralSnapshotFreeze');

const NOW_ISO = '2026-12-09T19:30:00.000Z';
const BASE_INPUT: FreezeBilateralArtifactSnapshotInput = {
  issuerNonprofitId: 'np-narika',
  artifactKind: 'formal_letter_loi',
  title: 'FY27 LOI',
  canonicalDocumentAst: { kind: 'loi' },
};

const freezeError = async (
  overrides: Partial<FreezeBilateralArtifactSnapshotInput>,
): Promise<string | undefined> =>
  (await freezeBilateralArtifactSnapshot({ ...BASE_INPUT, ...overrides })).error?.message;

function makeSnapshot(
  overrides: Partial<BilateralArtifactSnapshot> = {},
): BilateralArtifactSnapshot {
  return {
    id: 'snap-freeze-1',
    issuer_nonprofit_id: 'np-narika',
    issuer_principal_id: null,
    counterparty_principal_id: null,
    tenant_id: 'np-narika',
    artifact_kind: 'full_grant_proposal',
    visibility_state: 'frozen_private',
    title: 'FY27 Proposal',
    version_number: 1,
    canonical_document_ast: { kind: 'proposal' },
    structured_schedules: {},
    attachment_manifest: [],
    content_sha256: '0'.repeat(64),
    approved_by: 'approver-ed-1',
    approved_at: NOW_ISO,
    shared_at: null,
    source_system: 'mindlight',
    source_record_id: null,
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    deleted_at: null,
    ...overrides,
  };
}

beforeEach(() => {
  queued.clear();
  recordedCalls.length = 0;
  mockUserId = 'approver-ed-1';
  mockAuthError = null;
});

describe('bilateralSnapshotFreeze', () => {
  it('validates helper exports and authenticated user requirement', async () => {
    expect(SNAPSHOT_COLS).toContain('content_sha256');
    const failed = snapshotFail<string>('denied');
    expect(failed.data).toBeNull();
    expect(failed.error?.message).toBe('denied');

    mockUserId = '  user-42  ';
    expect((await requireSnapshotUserId('freeze')).data).toBe('user-42');

    mockUserId = '   ';
    expect((await requireSnapshotUserId('freeze')).error?.message).toBe(
      'Sign in required to freeze.',
    );

    mockUserId = 'user-42';
    mockAuthError = { message: 'jwt expired' };
    expect((await requireSnapshotUserId('freeze')).error?.message).toBe(
      'Sign in required to freeze.',
    );
  });

  it('rejects invalid titles, kinds, versions, issuers, counterparty, ASTs, and unauthenticated callers', async () => {
    expect(await freezeError({ title: '   ' })).toMatch(/between 1 and 240/);
    expect(await freezeError({ title: 'x'.repeat(241) })).toMatch(/between 1 and 240/);
    expect(await freezeError({ artifactKind: 'unknown_kind' as BilateralArtifactKind })).toMatch(
      /Unsupported artifactKind/,
    );
    expect(await freezeError({ versionNumber: 0 })).toMatch(/integer >= 1/);
    expect(await freezeError({ issuerNonprofitId: null, issuerPrincipalId: null })).toMatch(
      /issuerNonprofitId or issuerPrincipalId is required/,
    );
    expect(await freezeError({ shareImmediately: true })).toMatch(
      /counterpartyPrincipalId is required when shareImmediately/,
    );
    expect(await freezeError({ canonicalDocumentAst: { bad: Number.NaN } })).toMatch(/NaN/);

    mockUserId = null;
    expect(await freezeError({ issuerPrincipalId: 'prin-1', issuerNonprofitId: null })).toMatch(
      /Sign in required/,
    );
    expect(recordedCalls).toHaveLength(0);
  });

  it('inserts frozen_private or shared_bilateral snapshots with computed SHA-256 and surfaces DB errors', async () => {
    const ast = { kind: 'proposal', sections: [{ id: 's1' }] };
    const expectedSha = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: ast,
      structuredSchedules: { total: 1000 },
      attachmentManifest: [{ id: 'a1' }],
    });
    enqueue(
      'bilateral_artifact_snapshots',
      makeSnapshot({
        issuer_nonprofit_id: null,
        issuer_principal_id: 'prin-issuer',
        counterparty_principal_id: 'fdn-1',
        visibility_state: 'shared_bilateral',
        version_number: 2,
        content_sha256: expectedSha,
        shared_at: NOW_ISO,
      }),
    );

    const res = await freezeBilateralArtifactSnapshot({
      issuerPrincipalId: '  prin-issuer  ',
      counterpartyPrincipalId: '  fdn-1 ',
      artifactKind: 'full_grant_proposal',
      title: '  FY27 Proposal v2  ',
      versionNumber: 2,
      canonicalDocumentAst: ast,
      structuredSchedules: { total: 1000 },
      attachmentManifest: [{ id: 'a1' }],
      shareImmediately: true,
      sourceSystem: '  grants_room ',
      sourceRecordId: '  app-9 ',
    });
    expect(res.error).toBeNull();
    expect(res.data?.visibility_state).toBe('shared_bilateral');
    expect(recordedCalls[0]?.op).toBe('insert');
    expect(recordedCalls[0]?.payload).toMatchObject({
      issuer_nonprofit_id: null,
      issuer_principal_id: 'prin-issuer',
      counterparty_principal_id: 'fdn-1',
      visibility_state: 'shared_bilateral',
      title: 'FY27 Proposal v2',
      version_number: 2,
      content_sha256: expectedSha,
      approved_by: 'approver-ed-1',
      source_system: 'grants_room',
      source_record_id: 'app-9',
    });
    expect(typeof recordedCalls[0]?.payload?.shared_at).toBe('string');

    enqueue('bilateral_artifact_snapshots', null, { message: 'rls insert denied' });
    expect(await freezeError({ artifactKind: 'financial_schedule' })).toBe('rls insert denied');
  });

  it('promotes existing draft snapshots and rejects missing, non-draft, or raced rows', async () => {
    enqueue('bilateral_artifact_snapshots', null, { message: 'lookup failed' });
    expect(await freezeError({ snapshotId: 'snap-missing' })).toBe('lookup failed');

    enqueue('bilateral_artifact_snapshots', null);
    expect(await freezeError({ snapshotId: 'snap-missing' })).toBe(
      'Bilateral artifact snapshot not found.',
    );

    enqueue('bilateral_artifact_snapshots', makeSnapshot({ visibility_state: 'frozen_private' }));
    expect(await freezeError({ snapshotId: 'snap-freeze-1' })).toMatch(
      /already frozen_private and immutable/,
    );

    const draftRow = makeSnapshot({
      visibility_state: 'draft',
      counterparty_principal_id: 'fdn-existing',
      approved_by: null,
      approved_at: null,
    });
    enqueue('bilateral_artifact_snapshots', draftRow);
    enqueue('bilateral_artifact_snapshots', null);
    expect(await freezeError({ snapshotId: 'snap-freeze-1' })).toBe('Snapshot freeze failed.');

    enqueue('bilateral_artifact_snapshots', draftRow);
    enqueue(
      'bilateral_artifact_snapshots',
      makeSnapshot({
        visibility_state: 'frozen_private',
        counterparty_principal_id: 'fdn-existing',
        artifact_kind: 'formal_letter_loi',
      }),
    );
    const promoted = await freezeBilateralArtifactSnapshot({
      ...BASE_INPUT,
      snapshotId: 'snap-freeze-1',
      title: 'Promoted LOI',
    });
    expect(promoted.error).toBeNull();
    expect(promoted.data?.visibility_state).toBe('frozen_private');
    expect(recordedCalls.at(-1)?.payload?.counterparty_principal_id).toBe('fdn-existing');
    expect(recordedCalls.at(-1)?.payload?.shared_at).toBeNull();
  });
});
