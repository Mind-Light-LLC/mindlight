import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  foundationGmsApi,
  grantsApi,
  roomsForStakeholder,
  stakeholderWorkspacesApi,
  type BilateralClarificationThread,
} from '@api';
import type { CardActionExecutionContext } from './cardActionTypes';
import {
  buildBilateralSnapshotUndo,
  createCustomWorkspaceWithUndo,
  isWave1PreviewScope,
  recordLiveFoundationReview,
  releaseLiveFoundationTranche,
  requireWave1TargetNonprofit,
  submitLiveNonprofitGrantSnapshot,
  syncLiveFoundationClarification,
  toSafeWave1Error,
  unwrapWave1Api,
} from './wave1PersistenceHelpers';

function makeCtx(overrides?: Partial<CardActionExecutionContext>): CardActionExecutionContext {
  return {
    principalKind: 'foundation',
    principalId: 'prin-1',
    workspaceScopeId: 'scope-1',
    targetNonprofitId: 'np-1',
    orgName: 'San Lorenzo Family Help Center',
    card: roomsForStakeholder('foundation')[0].cards[0],
    data: null,
    formValues: {},
    ...overrides,
  };
}

describe('wave1PersistenceHelpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('evaluates preview scope, requires target nonprofits, unwraps API envelopes, and sanitizes raw leaks', () => {
    expect(isWave1PreviewScope(makeCtx({ workspaceScopeId: 'org:preview:nonprofit' }))).toBe(true);
    expect(isWave1PreviewScope(makeCtx({ principalId: null }))).toBe(true);
    expect(isWave1PreviewScope(makeCtx())).toBe(false);

    expect(requireWave1TargetNonprofit(makeCtx(), 'missing')).toBe('np-1');
    expect(() =>
      requireWave1TargetNonprofit(makeCtx({ targetNonprofitId: ' ' }), 'missing'),
    ).toThrow('missing');

    expect(unwrapWave1Api({ data: 42, error: null })).toBe(42);
    expect(() => unwrapWave1Api({ data: null, error: { message: 'Rejected' } })).toThrow(
      'Rejected',
    );

    expect(toSafeWave1Error(new TypeError('null.from'), 'Foundation')).toContain(
      'Verify connection',
    );
    expect(
      toSafeWave1Error(new Error('permission denied for table grants'), 'Foundation'),
    ).toContain('Verify permissions');
    expect(toSafeWave1Error(new Error('No pending grant tranche'), 'Foundation')).toBe(
      'No pending grant tranche',
    );
  });

  it('builds reversible workspace and snapshot undo callbacks', async () => {
    expect(buildBilateralSnapshotUndo('', 'Foundation')).toBeUndefined();
    vi.spyOn(clearinghouseApi, 'revokeBilateralSnapshot').mockResolvedValueOnce({
      data: null,
      error: new Error('Already revoked'),
    });
    const snapUndo = buildBilateralSnapshotUndo('snap-1', 'Foundation')!;
    expect(await snapUndo()).toEqual({ ok: false, errorMessage: 'Already revoked' });

    vi.spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace').mockResolvedValue({
      id: 'ws-77',
      workspaceScopeId: 'scope-1',
      scopeKind: 'principal',
      slug: 'docket',
      label: 'Docket',
      iconName: 'Layers',
      colorId: 'iris',
      sourceMode: 'store',
      schemaColumns: [],
      provenanceSummary: 'Verified',
      sortOrder: 0,
      createdBy: 'u-1',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    const archiveSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveCustomWorkspace')
      .mockResolvedValue(undefined);
    const wsUndo = await createCustomWorkspaceWithUndo({
      workspaceScopeId: 'scope-1',
      scopeKind: 'principal',
      label: 'Docket',
      sourceMode: 'store',
    });
    expect(await wsUndo!()).toEqual({ ok: true });
    expect(archiveSpy).toHaveBeenCalledWith('ws-77', 'scope-1');
  });

  it('enforces fail-closed live Foundation review, tranche release, clarification append, and nonprofit unified grant submit', async () => {
    vi.spyOn(foundationGmsApi, 'listFoundationRfpSubmissions').mockResolvedValue({
      data: [],
      error: null,
    });
    await expect(
      recordLiveFoundationReview({
        ctx: makeCtx({ targetNonprofitId: null }),
        foundationPrincipalId: 'prin-1',
        recommendation: 'advance',
        overallScore: 88,
      }),
    ).rejects.toThrow(/Select a live RFP submission/);

    vi.spyOn(foundationGmsApi, 'listFoundationGrantTranches').mockResolvedValue({
      data: [],
      error: null,
    });
    await expect(
      releaseLiveFoundationTranche({
        ctx: makeCtx(),
        foundationPrincipalId: 'prin-1',
        paymentReference: 'ACH-1',
        disbursedAt: '2026-12-14T00:00:00.000Z',
      }),
    ).rejects.toThrow(/No pending grant tranche/);

    vi.spyOn(foundationGmsApi, 'listBilateralClarificationThreads').mockResolvedValue({
      data: [
        {
          id: 'thr-1',
          subject: 'Invoice',
          status: 'awaiting_nonprofit',
        } as BilateralClarificationThread,
      ],
      error: null,
    });
    const appendSpy = vi
      .spyOn(foundationGmsApi, 'appendBilateralClarificationMessage')
      .mockResolvedValue({ data: null, error: null });
    await syncLiveFoundationClarification({
      ctx: makeCtx(),
      foundationPrincipalId: 'prin-1',
      subject: 'Invoice',
      topicKind: 'budget',
      body: 'Please attach receipt.',
    });
    expect(appendSpy).toHaveBeenCalledWith({
      threadId: 'thr-1',
      body: 'Please attach receipt.',
      senderSide: 'foundation',
    });

    vi.spyOn(grantsApi, 'listApplications').mockResolvedValue({
      data: [],
      error: null,
      count: 0,
      hasMore: false,
    });
    await expect(
      submitLiveNonprofitGrantSnapshot({
        ctx: makeCtx(),
        nonprofitId: 'np-1',
        title: 'Q4 Report',
        note: 'Verified',
        cents: 2500000,
      }),
    ).rejects.toThrow(/Select or create an active grant application/);
  });
});
