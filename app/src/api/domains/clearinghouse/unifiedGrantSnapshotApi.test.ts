import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BilateralArtifactSnapshot,
  UnifiedFoundationRfpSubmissionRow,
  UnifiedGrantApplicationRow,
} from './bilateralSnapshotTypes';

interface MockOutcome {
  data: unknown;
  error: { message: string } | null;
}

const queued = new Map<string, MockOutcome[]>();

function enqueue(table: string, data: unknown, error: { message: string } | null = null): void {
  const list = queued.get(table) ?? [];
  list.push({ data, error });
  queued.set(table, list);
}

const dequeue = (table: string): MockOutcome =>
  queued.get(table)?.shift() ?? { data: null, error: null };

function createChain(table: string): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    insert: () => chain,
    update: () => chain,
    eq: () => chain,
    is: () => chain,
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
            data: { user: { id: 'ed-approver-1' } },
            error: null,
          }),
      },
    },
  },
}));

const { submitUnifiedGrantSnapshot } = await import('./index');

beforeEach(() => {
  queued.clear();
});

const NOW_ISO = '2026-12-09T19:10:00.000Z';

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
    attachment_manifest: [],
    content_sha256: 'a'.repeat(64),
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

describe('submitUnifiedGrantSnapshot off-platform export + bilateral foundation GMS linkage', () => {
  it('freezes private snapshot for off-platform grant export and bilateral GMS submission for active or shadow foundation', async () => {
    const privateSnap = makeSnapshot({ id: 'snap-off-1', visibility_state: 'frozen_private' });
    const linkedAppOff: UnifiedGrantApplicationRow = {
      id: 'app-off-1',
      nonprofit_id: 'np-narika',
      grant_opportunity_id: 'opp-1',
      status: 'submitted',
      title: 'Off-Platform Community Grant',
      funder_name: 'County Foundation',
      funder_principal_id: null,
      latest_snapshot_id: 'snap-off-1',
      approved_by_user: 'ed-approver-1',
      approved_at: NOW_ISO,
      submitted_date: NOW_ISO,
      updated_at: NOW_ISO,
    };
    enqueue('bilateral_artifact_snapshots', privateSnap);
    enqueue('nonprofit_grant_applications', linkedAppOff);

    const offRes = await submitUnifiedGrantSnapshot({
      nonprofitId: 'np-narika',
      grantApplicationId: 'app-off-1',
      title: 'Off-Platform Community Grant',
      canonicalDocumentAst: { kind: 'document' },
    });
    expect(offRes.error).toBeNull();
    expect(offRes.data?.deliveryMode).toBe('off_platform_export_only');
    expect(offRes.data?.foundationSubmission).toBeNull();
    expect(offRes.data?.grantApplication.latest_snapshot_id).toBe('snap-off-1');

    const bilateralSnap = makeSnapshot({
      id: 'snap-gms-1',
      visibility_state: 'shared_bilateral',
      counterparty_principal_id: 'fdn-shadow-1',
      shared_at: NOW_ISO,
    });
    const gmsSub: UnifiedFoundationRfpSubmissionRow = {
      id: 'sub-gms-1',
      rfp_id: 'rfp-1',
      foundation_principal_id: 'fdn-shadow-1',
      nonprofit_id: 'np-narika',
      tenant_id: 'fdn-shadow-1',
      submission_title: 'FY27 Survivor Housing Proposal',
      program_area: 'Housing Stability',
      requested_amount_cents: 5000000,
      status: 'submitted',
      submitted_by: 'ed-approver-1',
      submitted_at: NOW_ISO,
      narrative_payload: bilateralSnap.canonical_document_ast,
      budget_payload: bilateralSnap.structured_schedules,
      data_room_snapshot_id: null,
      artifact_snapshot_id: 'snap-gms-1',
      source_system: 'mindlight',
      source_record_id: 'app-gms-1',
      created_at: NOW_ISO,
      updated_at: NOW_ISO,
      deleted_at: null,
    };

    enqueue('stakeholder_principals', {
      id: 'fdn-shadow-1',
      principal_kind: 'foundation',
      display_name: 'East Bay Shadow Foundation',
      metadata: { claim_status: 'unclaimed_shadow' },
      deleted_at: null,
    });
    enqueue('bilateral_artifact_snapshots', bilateralSnap);
    enqueue('nonprofit_grant_applications', {
      ...linkedAppOff,
      id: 'app-gms-1',
      funder_principal_id: 'fdn-shadow-1',
      latest_snapshot_id: 'snap-gms-1',
    });
    enqueue('foundation_rfp_submissions', null);
    enqueue('foundation_rfp_submissions', gmsSub);

    const gmsRes = await submitUnifiedGrantSnapshot({
      nonprofitId: 'np-narika',
      grantApplicationId: 'app-gms-1',
      title: 'FY27 Survivor Housing Proposal',
      counterpartyPrincipalId: 'fdn-shadow-1',
      rfpId: 'rfp-1',
      programArea: 'Housing Stability',
      requestedAmountCents: 5000000,
      canonicalDocumentAst: bilateralSnap.canonical_document_ast,
      structuredSchedules: bilateralSnap.structured_schedules,
    });
    expect(gmsRes.error).toBeNull();
    expect(gmsRes.data?.deliveryMode).toBe('bilateral_foundation_gms');
    expect(gmsRes.data?.grantApplication.latest_snapshot_id).toBe('snap-gms-1');
    expect(gmsRes.data?.foundationSubmission?.artifact_snapshot_id).toBe('snap-gms-1');
  });
});
