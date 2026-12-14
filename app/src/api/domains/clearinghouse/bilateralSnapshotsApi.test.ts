import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BilateralArtifactSnapshot } from './bilateralSnapshotTypes';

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
let mockUserId: string | null = 'ed-approver-1';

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
    order: () => chain,
    limit: () => Promise.resolve(dequeue(table)),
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
            data: { user: mockUserId ? { id: mockUserId } : null },
            error: null,
          }),
      },
    },
  },
}));

const {
  computeBilateralSnapshotSha256,
  freezeBilateralArtifactSnapshot,
  listSharedSnapshotsForCounterparty,
  listSnapshotsForIssuer,
  revokeBilateralSnapshot,
  shareSnapshotWithCounterparty,
  verifyBilateralSnapshotIntegrity,
} = await import('./index');

beforeEach(() => {
  queued.clear();
  recordedCalls.length = 0;
  mockUserId = 'ed-approver-1';
});

const NOW_ISO = '2026-12-09T19:00:00.000Z';

function makeSnapshot(
  overrides: Partial<BilateralArtifactSnapshot> = {},
): BilateralArtifactSnapshot {
  return {
    id: 'snap-1',
    issuer_nonprofit_id: 'np-narika',
    issuer_principal_id: null,
    counterparty_principal_id: null,
    tenant_id: 'np-narika',
    artifact_kind: 'full_grant_proposal',
    visibility_state: 'frozen_private',
    title: 'FY27 Survivor Housing Proposal',
    version_number: 1,
    canonical_document_ast: { kind: 'document', sections: [{ id: 's1', heading: 'Need' }] },
    structured_schedules: { budget: [{ line: 'Direct Aid', cents: 5000000 }] },
    attachment_manifest: [{ attachment_id: 'att-1', filename: '990.pdf', sha256: 'a'.repeat(64) }],
    content_sha256: '0'.repeat(64),
    approved_by: 'ed-approver-1',
    approved_at: NOW_ISO,
    shared_at: null,
    source_system: 'mindlight',
    source_record_id: 'app-1',
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    deleted_at: null,
    ...overrides,
  };
}

describe('bilateralSnapshotsApi SHA-256 content addressing and lifecycle', () => {
  it('computes key-order invariant SHA-256 hashes and detects payload tampering', async () => {
    const hashA = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: { sections: [{ title: 'Summary', order: 1 }], kind: 'document' },
      structuredSchedules: { year: 2027, lines: [{ cents: 250000, code: 'personnel' }] },
      attachmentManifest: [{ sha256: 'b'.repeat(64), filename: 'audit.pdf' }],
    });
    const hashB = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: { kind: 'document', sections: [{ order: 1, title: 'Summary' }] },
      structuredSchedules: { lines: [{ code: 'personnel', cents: 250000 }], year: 2027 },
      attachmentManifest: [{ filename: 'audit.pdf', sha256: 'b'.repeat(64) }],
    });
    expect(hashA).toMatch(/^[0-9a-f]{64}$/);
    expect(hashA).toBe(hashB);

    const snap = makeSnapshot({
      canonical_document_ast: { kind: 'document', sections: [{ order: 1, title: 'Summary' }] },
      structured_schedules: { lines: [{ code: 'personnel', cents: 250000 }], year: 2027 },
      attachment_manifest: [{ filename: 'audit.pdf', sha256: 'b'.repeat(64) }],
      content_sha256: hashA,
    });
    expect(await verifyBilateralSnapshotIntegrity(snap)).toBe(true);
    expect(
      await verifyBilateralSnapshotIntegrity({
        ...snap,
        structured_schedules: { lines: [{ code: 'personnel', cents: 999999 }], year: 2027 },
      }),
    ).toBe(false);
    await expect(
      computeBilateralSnapshotSha256({ canonicalDocumentAst: { bad: Number.NaN } }),
    ).rejects.toThrow(/NaN/);
  });

  it('freezes, shares, revokes, scopes counterparty reads, and blocks illegal transitions', async () => {
    mockUserId = null;
    const unauth = await freezeBilateralArtifactSnapshot({
      issuerNonprofitId: 'np-narika',
      artifactKind: 'formal_letter_loi',
      title: 'LOI v1',
      canonicalDocumentAst: { kind: 'loi' },
    });
    expect(unauth.error?.message).toMatch(/Sign in required/);
    mockUserId = 'ed-approver-1';

    const expectedSha = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: { kind: 'loi' },
    });
    const frozenSnap = makeSnapshot({
      artifact_kind: 'formal_letter_loi',
      content_sha256: expectedSha,
    });
    enqueue('bilateral_artifact_snapshots', frozenSnap);
    const frozenRes = await freezeBilateralArtifactSnapshot({
      issuerNonprofitId: 'np-narika',
      artifactKind: 'formal_letter_loi',
      title: 'LOI v1',
      canonicalDocumentAst: { kind: 'loi' },
    });
    expect(frozenRes.error).toBeNull();
    expect(recordedCalls[0]?.payload?.content_sha256).toBe(expectedSha);
    expect(recordedCalls[0]?.payload?.visibility_state).toBe('frozen_private');

    enqueue('bilateral_artifact_snapshots', frozenSnap);
    const refreeze = await freezeBilateralArtifactSnapshot({
      snapshotId: 'snap-1',
      artifactKind: 'formal_letter_loi',
      title: 'Mutated LOI',
      canonicalDocumentAst: { kind: 'tampered' },
    });
    expect(refreeze.error?.message).toMatch(/immutable/);

    enqueue('bilateral_artifact_snapshots', makeSnapshot({ visibility_state: 'draft' }));
    const draftShare = await shareSnapshotWithCounterparty({
      snapshotId: 'snap-1',
      counterpartyPrincipalId: 'fdn-1',
    });
    expect(draftShare.error?.message).toMatch(/frozen with human approval/);

    const sharedSnap = makeSnapshot({
      visibility_state: 'shared_bilateral',
      counterparty_principal_id: 'fdn-1',
      shared_at: NOW_ISO,
    });
    enqueue('bilateral_artifact_snapshots', frozenSnap);
    enqueue('bilateral_artifact_snapshots', sharedSnap);
    const shareRes = await shareSnapshotWithCounterparty({
      snapshotId: 'snap-1',
      counterpartyPrincipalId: 'fdn-1',
    });
    expect(shareRes.data?.visibility_state).toBe('shared_bilateral');

    const revokedSnap = makeSnapshot({ ...sharedSnap, visibility_state: 'revoked' });
    enqueue('bilateral_artifact_snapshots', sharedSnap);
    enqueue('bilateral_artifact_snapshots', revokedSnap);
    expect((await revokeBilateralSnapshot('snap-1')).data?.visibility_state).toBe('revoked');

    enqueue('bilateral_artifact_snapshots', revokedSnap);
    const reshare = await shareSnapshotWithCounterparty({
      snapshotId: 'snap-1',
      counterpartyPrincipalId: 'fdn-1',
    });
    expect(reshare.error?.message).toMatch(/Revoked snapshot cannot be re-shared/);

    enqueue('bilateral_artifact_snapshots', [frozenSnap]);
    expect((await listSnapshotsForIssuer({ issuerNonprofitId: 'np-narika' })).data).toHaveLength(1);

    enqueue('bilateral_artifact_snapshots', [sharedSnap]);
    expect((await listSharedSnapshotsForCounterparty('fdn-1')).data).toHaveLength(1);
    expect(recordedCalls.at(-1)?.filters).toContainEqual([
      'eq:visibility_state',
      'shared_bilateral',
    ]);
  });
});
