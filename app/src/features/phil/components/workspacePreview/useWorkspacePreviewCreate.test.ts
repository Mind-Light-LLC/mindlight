// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listWorkItems, approve, reject } = vi.hoisted(() => ({
  listWorkItems: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  intelligenceApi: { listWorkItems },
}));
vi.mock('@api/domains/workspaceAgency', () => ({
  workspaceAgencyApi: { approve, reject },
}));

import {
  announceCreatedPage,
  matchStagedWorkspaceRow,
  OPEN_WORKSPACE_PAGE_EVENT,
  REFRESH_CUSTOM_WORKSPACES_EVENT,
  stateForRow,
  useWorkspacePreviewBeacon,
  useWorkspacePreviewCreate,
  WORKSPACE_PREVIEW_EVENT,
} from './useWorkspacePreviewCreate';
import { PANTRY_ACTION, PENDING_ROW } from './workspacePreviewFixture';

const args = PANTRY_ACTION.args as Record<string, unknown>;
const committed = {
  pageId: 'page-1',
  title: 'Food Pantry',
  workspaceTab: 'programs',
  alreadyExists: false,
  placedCardKeys: ['households'],
  viewInstallIds: ['inst-1'],
  cannotShow: [],
};

function listen(name: string) {
  const seen: unknown[] = [];
  const fn = (e: Event) => seen.push((e as CustomEvent).detail ?? null);
  window.addEventListener(name, fn);
  return { seen, stop: () => window.removeEventListener(name, fn) };
}

beforeEach(() => {
  listWorkItems.mockReset();
  approve.mockReset();
  reject.mockReset();
});

describe('matchStagedWorkspaceRow', () => {
  it('finds the newest row for the exact staged args, whatever the key order', () => {
    const reordered = { preview: args.preview, title: 'Food Pantry' };
    const rows = [
      {
        id: 'other',
        capability_key: 'stage_widget_create',
        draft_action: PENDING_ROW.draft_action,
      },
      { ...PENDING_ROW, id: 'wi-new' },
      PENDING_ROW,
    ];
    expect(matchStagedWorkspaceRow(rows, reordered)).toEqual({
      id: 'wi-new',
      status: 'pending_approval',
    });
    expect(matchStagedWorkspaceRow(rows, { title: 'Other' })).toBeNull();
    expect(matchStagedWorkspaceRow(null, args)).toBeNull();
  });

  it('maps a row status to what the card can do', () => {
    expect(stateForRow({ id: 'wi-1', status: 'pending_approval' })).toEqual({
      phase: 'ready',
      workItemId: 'wi-1',
    });
    expect(stateForRow({ id: 'wi-1', status: 'executed' }).phase).toBe('closed');
    expect(stateForRow({ id: 'wi-1', status: 'rejected' }).phase).toBe('closed');
    expect(stateForRow({ id: 'wi-1', status: 'approved' }).phase).toBe('closed');
    expect(stateForRow(null).phase).toBe('missing');
  });
});

describe('useWorkspacePreviewCreate', () => {
  it('creates with the reviewed draft and tells the rail to refresh', async () => {
    listWorkItems.mockResolvedValue({ data: [PENDING_ROW], error: null });
    approve.mockResolvedValue({ ok: true, status: 'executed', workItemId: 'wi-1', committed });
    const refresh = listen(REFRESH_CUSTOM_WORKSPACES_EVENT);
    const { result } = renderHook(() => useWorkspacePreviewCreate('np-1', args));
    await waitFor(() => expect(result.current.state.phase).toBe('ready'));
    await act(() => result.current.create({ title: 'Pantry' }, 'note'));
    expect(approve).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      workItemId: 'wi-1',
      editedDraft: { title: 'Pantry' },
      resolutionNote: 'note',
    });
    expect(result.current.state).toEqual({ phase: 'created', committed });
    expect(refresh.seen).toHaveLength(1);
    refresh.stop();
  });

  it("shows the server's refusal and lets the person try again", async () => {
    listWorkItems.mockResolvedValue({ data: [PENDING_ROW], error: null });
    approve.mockResolvedValue({ ok: false, reason: 'refused', message: 'Only the asker.' });
    const { result } = renderHook(() => useWorkspacePreviewCreate('np-1', args));
    await waitFor(() => expect(result.current.state.phase).toBe('ready'));
    await act(() => result.current.create({}, 'n'));
    expect(result.current.state).toEqual({
      phase: 'refused',
      workItemId: 'wi-1',
      note: 'Only the asker.',
    });
    approve.mockResolvedValue({ ok: true, status: 'rejected', workItemId: 'wi-1' });
    await act(() => result.current.create({}, 'n'));
    expect(result.current.state.phase).toBe('refused');
    expect(approve).toHaveBeenCalledTimes(2);
  });

  it('does nothing on Create before the row is found or when it is missing', async () => {
    listWorkItems.mockResolvedValue({ data: null, error: new Error('down') });
    const { result } = renderHook(() => useWorkspacePreviewCreate('np-1', args));
    await waitFor(() => expect(result.current.state.phase).toBe('missing'));
    await act(() => result.current.create({}, 'n'));
    expect(approve).not.toHaveBeenCalled();
  });

  it('treats a failed list read as missing', async () => {
    listWorkItems.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useWorkspacePreviewCreate('np-1', args));
    await waitFor(() => expect(result.current.state.phase).toBe('missing'));
  });

  it('Not now rejects the row and sets the card aside', async () => {
    listWorkItems.mockResolvedValue({ data: [PENDING_ROW], error: null });
    reject.mockResolvedValue({ ok: false, reason: 'refused', message: 'no' });
    const { result } = renderHook(() => useWorkspacePreviewCreate('np-1', args));
    await waitFor(() => expect(result.current.state.phase).toBe('ready'));
    await act(() => result.current.dismiss());
    expect(reject).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      workItemId: 'wi-1',
      resolutionNote: 'Not now',
    });
    expect(result.current.state.phase).toBe('dismissed');
  });

  it('Not now without a row only sets the card aside', async () => {
    listWorkItems.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useWorkspacePreviewCreate('np-1', args));
    await waitFor(() => expect(result.current.state.phase).toBe('missing'));
    await act(() => result.current.dismiss());
    expect(reject).not.toHaveBeenCalled();
    expect(result.current.state.phase).toBe('dismissed');
  });
});

describe('rail events', () => {
  it('announces the open preview and clears it when it closes', () => {
    const beacon = listen(WORKSPACE_PREVIEW_EVENT);
    const { rerender, unmount } = renderHook(
      ({ open }) => useWorkspacePreviewBeacon('card-1', 'Food Pantry', 'programs', open),
      { initialProps: { open: true } },
    );
    expect(beacon.seen).toEqual([
      { open: true, cardId: 'card-1', name: 'Food Pantry', colorId: 'programs' },
    ]);
    rerender({ open: false });
    expect(beacon.seen[1]).toEqual({ open: false, cardId: 'card-1' });
    unmount();
    expect(beacon.seen).toHaveLength(2);
    beacon.stop();
  });

  it('asks the rail to open the new page only when the person opens it', () => {
    const opened = listen(OPEN_WORKSPACE_PAGE_EVENT);
    announceCreatedPage(committed, false);
    expect(opened.seen).toEqual([]);
    announceCreatedPage(committed, true);
    expect(opened.seen).toEqual([{ pageId: 'page-1', title: 'Food Pantry', tab: 'programs' }]);
    opened.stop();
  });
});
