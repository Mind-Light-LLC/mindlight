import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@api/client', () => ({ default: { invoke } }));

import {
  approveWorkspaceAgencyItem,
  buildWorkspaceAgencyDecisionArgs,
  readWorkspaceAgencyResult,
  readWorkspacePageCommitted,
  rejectWorkspaceAgencyItem,
  workspaceAgencyApi,
} from './workspaceAgency';

const COMMITTED = {
  kind: 'workspace_page',
  pageId: 'page-1',
  workspaceTab: 'programs',
  title: 'Food Pantry',
  alreadyExists: false,
  placedCardKeys: ['households-this-week', 'running-low'],
  viewInstallIds: ['inst-1', ''],
  cannotShow: ['Client satisfaction survey'],
};

const EXECUTED = {
  ok: true,
  workItemId: 'wi-1',
  status: 'executed',
  capabilityKey: 'stage_workspace_create',
  committed: COMMITTED,
};

const params = { nonprofitId: 'np-1', workItemId: 'wi-1' };

describe('workspaceAgency', () => {
  beforeEach(() => invoke.mockReset());

  it('builds the approve body with the edited draft and note only when set', () => {
    expect(buildWorkspaceAgencyDecisionArgs(params, 'approve')).toEqual({
      action: 'workspace-agency-approve',
      nonprofitId: 'np-1',
      workItemId: 'wi-1',
      decision: 'approve',
    });
    const edited = { title: 'Pantry', cards: [] };
    expect(
      buildWorkspaceAgencyDecisionArgs(
        { ...params, editedDraft: edited, resolutionNote: ' Changed: name ' },
        'approve',
      ),
    ).toEqual({
      action: 'workspace-agency-approve',
      nonprofitId: 'np-1',
      workItemId: 'wi-1',
      decision: 'approve',
      editedDraft: edited,
      resolutionNote: 'Changed: name',
    });
  });

  it('never sends an edited draft with a rejection', () => {
    const body = buildWorkspaceAgencyDecisionArgs({ ...params, editedDraft: { a: 1 } }, 'reject');
    expect(body.decision).toBe('reject');
    expect(body).not.toHaveProperty('editedDraft');
  });

  it('reads a page commit and drops empty ids', () => {
    expect(readWorkspacePageCommitted(COMMITTED)).toEqual({
      pageId: 'page-1',
      title: 'Food Pantry',
      workspaceTab: 'programs',
      alreadyExists: false,
      placedCardKeys: ['households-this-week', 'running-low'],
      viewInstallIds: ['inst-1'],
      cannotShow: ['Client satisfaction survey'],
    });
    expect(readWorkspacePageCommitted({ ...COMMITTED, kind: 'organization' })).toBeNull();
    expect(readWorkspacePageCommitted({ ...COMMITTED, pageId: '' })).toBeNull();
    expect(readWorkspacePageCommitted(null)).toBeNull();
    expect(readWorkspacePageCommitted({ kind: 'workspace_page', pageId: 'p', title: 'T' })).toEqual(
      {
        pageId: 'p',
        title: 'T',
        workspaceTab: 'programs',
        alreadyExists: false,
        placedCardKeys: [],
        viewInstallIds: [],
        cannotShow: [],
      },
    );
  });

  it('reads a long build handoff and drops an unusable one', () => {
    const handoff = {
      title: 'Finish setting up Food Pantry',
      taskKind: 'workspace_build',
      steps: ['Build the Pantry stock card', 'Stage each change for your review'],
      estimatedMinutes: 4,
      instructions: 'Finish setting up the workspace page.',
      allowedActions: ['stage_widget_create'],
      handedOffCards: ['Pantry stock'],
    };
    expect(readWorkspacePageCommitted({ ...COMMITTED, handoff })?.handoff).toEqual(handoff);
    expect(
      readWorkspacePageCommitted({ ...COMMITTED, handoff: { ...handoff, steps: ['One'] } }),
    ).not.toHaveProperty('handoff');
    expect(readWorkspacePageCommitted(COMMITTED)).not.toHaveProperty('handoff');
  });

  it('fails closed on an answer it cannot read', () => {
    expect(readWorkspaceAgencyResult(null).ok).toBe(false);
    expect(readWorkspaceAgencyResult({ ok: true, status: 'executed' })).toEqual({
      ok: false,
      reason: 'unreadable',
      message: 'Phil returned an unexpected response.',
    });
    expect(readWorkspaceAgencyResult({ ok: false, error: 'Nope' })).toEqual({
      ok: false,
      reason: 'not_committed',
      message: 'Nope',
    });
    expect(readWorkspaceAgencyResult({ ok: true, status: 'rejected', workItemId: 'wi-1' })).toEqual(
      { ok: true, status: 'rejected', workItemId: 'wi-1' },
    );
  });

  it('approves through the phil function and returns what was made', async () => {
    invoke.mockResolvedValue({ data: EXECUTED, error: null });
    const out = await approveWorkspaceAgencyItem({ ...params, editedDraft: { title: 'X' } });
    expect(invoke).toHaveBeenCalledWith('phil', {
      action: 'workspace-agency-approve',
      nonprofitId: 'np-1',
      workItemId: 'wi-1',
      decision: 'approve',
      editedDraft: { title: 'X' },
    });
    expect(out.ok && out.status === 'executed' && out.committed.pageId).toBe('page-1');
  });

  it("keeps the server's own words when it refuses", async () => {
    invoke.mockResolvedValue({
      data: null,
      error: new Error('Only the person who asked for this workspace, or an admin, can create it.'),
    });
    expect(await approveWorkspaceAgencyItem(params)).toEqual({
      ok: false,
      reason: 'refused',
      message: 'Only the person who asked for this workspace, or an admin, can create it.',
    });
    invoke.mockResolvedValue({ data: null, error: new Error('  ') });
    const blank = await approveWorkspaceAgencyItem(params);
    expect(blank.ok === false && blank.message).toBe('Phil could not finish this. Try again.');
  });

  it('never throws when the call returns nothing readable', async () => {
    invoke.mockResolvedValue(undefined);
    const out = await workspaceAgencyApi.approve(params);
    expect(out.ok === false && out.reason).toBe('transport_error');
  });

  it('rejects for Not now', async () => {
    invoke.mockResolvedValue({ data: { ok: true, status: 'rejected', workItemId: 'wi-1' } });
    const out = await rejectWorkspaceAgencyItem({ ...params, resolutionNote: 'Not now' });
    expect(invoke.mock.calls[0]?.[1]).toMatchObject({
      decision: 'reject',
      resolutionNote: 'Not now',
    });
    expect(out).toEqual({ ok: true, status: 'rejected', workItemId: 'wi-1' });
  });
});
