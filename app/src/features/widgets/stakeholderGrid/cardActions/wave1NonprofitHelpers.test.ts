import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  roomsForStakeholder,
  stakeholderWorkspacesApi,
  type BilateralArtifactSnapshot,
} from '@api';
import type { CardActionExecutionContext } from './cardActionTypes';
import {
  executeNonprofitLiveEffects,
  freezeNonprofitArtifactWithUndo,
  parseNonprofitField,
  resolveNonprofitValues,
} from './wave1NonprofitHelpers';

function makeNonprofitCtx(
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  return {
    principalKind: 'nonprofit',
    principalId: 'prin-np-1',
    workspaceScopeId: 'scope-np-1',
    targetNonprofitId: 'np-1',
    orgName: 'San Lorenzo Family Help Center',
    card: roomsForStakeholder('nonprofit')[0].cards[0],
    data: null,
    formValues: {},
    ...overrides,
  };
}

describe('wave1NonprofitHelpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses nonprofit field specs and resolves trimmed form values with defaults', () => {
    const f1 = parseNonprofitField('#amount~Amount~4250');
    const f2 = parseNonprofitField('?mode~Mode~csv|CSV Store;describe|Describe');
    const f3 = parseNonprofitField('vendor~Vendor~Cold Storage');

    expect(f1).toMatchObject({ key: 'amount', kind: 'number', defaultValue: '4250' });
    expect(f2).toMatchObject({ key: 'mode', kind: 'select', defaultValue: 'csv' });
    expect(f3).toMatchObject({ key: 'vendor', kind: 'text', defaultValue: 'Cold Storage' });

    const resolved = resolveNonprofitValues(
      makeNonprofitCtx({ formValues: { amount: '  9000 ', vendor: '' } }),
      [f1, f2, f3],
    );
    expect(resolved).toEqual({ amount: '9000', mode: 'csv', vendor: 'Cold Storage' });
  });

  it('freezes nonprofit bilateral artifact snapshots and wires revokeBilateralSnapshot undo', async () => {
    vi.spyOn(clearinghouseApi, 'freezeBilateralArtifactSnapshot').mockResolvedValue({
      data: { id: 'snap-np-99' } as BilateralArtifactSnapshot,
      error: null,
    });
    const revokeSpy = vi
      .spyOn(clearinghouseApi, 'revokeBilateralSnapshot')
      .mockResolvedValue({ data: { id: 'snap-np-99' } as BilateralArtifactSnapshot, error: null });

    const out = await freezeNonprofitArtifactWithUndo({
      issuerNonprofitId: 'np-1',
      artifactKind: 'financial_schedule',
      title: 'ASC 958 Release',
      canonicalDocumentAst: { releaseUsd: 12500 },
    });
    expect(out.undo).toBeDefined();
    expect(await out.undo!()).toEqual({ ok: true });
    expect(revokeSpy).toHaveBeenCalledWith('snap-np-99');
  });

  it('persists live store rows when a custom workspace exists and skips preview scopes', async () => {
    const previewOut = await executeNonprofitLiveEffects(
      {},
      makeNonprofitCtx({ workspaceScopeId: 'np:preview:nonprofit' }),
      ['Cash Pulse', '$184,500', 'Pulse'],
      'prov',
    );
    expect(previewOut).toEqual({});

    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([
      {
        id: 'ws-1',
        workspaceScopeId: 'scope-np-1',
        scopeKind: 'nonprofit',
        slug: 'ops',
        label: 'Ops',
        iconName: 'Layers',
        colorId: 'iris',
        sourceMode: 'csv',
        schemaColumns: [],
        provenanceSummary: 'Verified',
        sortOrder: 0,
        createdBy: 'u-1',
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ]);
    vi.spyOn(stakeholderWorkspacesApi, 'insertStoreRow').mockResolvedValue({
      id: 'row-created-7',
      workspaceId: 'ws-1',
      workspaceScopeId: 'scope-np-1',
      rowData: {},
      sourceOrigin: 'manual',
      provenanceRef: 'prov',
      createdBy: 'u-1',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });

    const liveOut = await executeNonprofitLiveEffects(
      {},
      makeNonprofitCtx(),
      ['Cash Pulse', '$184,500', 'Pulse'],
      'prov',
      { runLive: async () => undefined },
    );
    expect(liveOut.createdStoreRowId).toBe('row-created-7');
  });
});
