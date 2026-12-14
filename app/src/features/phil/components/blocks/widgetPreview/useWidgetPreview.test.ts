import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WidgetPreviewDraft } from './widgetPreviewModel';

const { listWorkItems, executeWorkItem, loadCustomViewSnapshot } = vi.hoisted(() => ({
  listWorkItems: vi.fn(),
  executeWorkItem: vi.fn(),
  loadCustomViewSnapshot: vi.fn(),
}));

vi.mock('@api', () => ({
  intelligenceApi: { listWorkItems },
  assistantActions: { executeWorkItem },
}));
vi.mock('@features/widgets', () => ({ loadCustomViewSnapshot }));

import { useWidgetAdd, useWidgetNumbers } from './useWidgetPreview';

const args = { name: 'Spring Gala RSVPs', tab: 'events' };
const draft: WidgetPreviewDraft = {
  name: 'Spring Gala RSVPs',
  summary: '',
  tab: 'events',
  face: 'goal',
  view: {
    title: 'Spring Gala RSVPs',
    mark: 'rings',
    dataset: 'event_rsvps',
    detailLevel: 'summary',
    span: 'standard',
  },
  args,
};
const row = (status: string) => ({
  id: 'wi-1',
  status,
  capability_key: 'stage_widget_create',
  draft_action: { taskAction: { args } },
});

beforeEach(() => {
  listWorkItems.mockReset();
  executeWorkItem.mockReset();
  loadCustomViewSnapshot.mockReset();
});

describe('useWidgetNumbers', () => {
  it("loads today's numbers for the draft's dataset", async () => {
    const snapshot = { events: [] };
    loadCustomViewSnapshot.mockResolvedValue(snapshot);
    const { result } = renderHook(() => useWidgetNumbers('org-1', draft));
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', snapshot }));
    expect(loadCustomViewSnapshot).toHaveBeenCalledWith('org-1', 'event_rsvps');
  });

  it('reports unavailable for a failed read, never a zero', async () => {
    loadCustomViewSnapshot.mockResolvedValue({});
    const { result } = renderHook(() => useWidgetNumbers('org-1', draft));
    await waitFor(() => expect(result.current.status).toBe('unavailable'));
  });

  it('reports unavailable when the loader throws', async () => {
    loadCustomViewSnapshot.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useWidgetNumbers('org-1', draft));
    await waitFor(() => expect(result.current.status).toBe('unavailable'));
  });

  it('reads nothing for a draft with no view', () => {
    const { result } = renderHook(() => useWidgetNumbers('org-1', { ...draft, view: null }));
    expect(result.current.status).toBe('unavailable');
    expect(loadCustomViewSnapshot).not.toHaveBeenCalled();
  });
});

describe('useWidgetAdd', () => {
  it('finds the bridged row and adds it through the existing approval', async () => {
    listWorkItems.mockResolvedValue({ data: [row('pending_approval')], error: null });
    executeWorkItem.mockResolvedValue({ success: true, data: null, message: 'Approved and run.' });
    const { result } = renderHook(() => useWidgetAdd('org-1', 'conv-1', draft));
    expect(result.current.state.phase).toBe('finding');
    await waitFor(() =>
      expect(result.current.state).toEqual({ phase: 'ready', workItemId: 'wi-1' }),
    );
    expect(listWorkItems).toHaveBeenCalledWith('org-1', { assistantKey: 'phil', limit: 50 });
    await act(async () => {
      await result.current.add();
    });
    expect(executeWorkItem).toHaveBeenCalledExactlyOnceWith('wi-1', {
      assistantKey: 'phil',
      conversationId: 'conv-1',
    });
    expect(result.current.state.phase).toBe('added');
  });

  it("shows the server's refusal verbatim and lets the person try again", async () => {
    listWorkItems.mockResolvedValue({ data: [row('pending_approval')], error: null });
    const refusal =
      'Your role needs an approver to add this card. Ask someone who can approve workspace changes.';
    executeWorkItem.mockResolvedValueOnce({ success: false, data: null, message: refusal });
    const { result } = renderHook(() => useWidgetAdd('org-1', null, draft));
    await waitFor(() => expect(result.current.state.phase).toBe('ready'));
    await act(async () => {
      await result.current.add();
    });
    expect(result.current.state).toEqual({ phase: 'refused', workItemId: 'wi-1', note: refusal });
    executeWorkItem.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.add();
    });
    expect(result.current.state).toMatchObject({ phase: 'refused', workItemId: 'wi-1' });
    expect(executeWorkItem).toHaveBeenCalledTimes(2);
  });

  it('says so when no row matches or the read fails, and Add does nothing', async () => {
    listWorkItems.mockResolvedValueOnce({ data: [], error: { message: 'nope' } });
    const { result } = renderHook(() => useWidgetAdd('org-1', null, draft));
    await waitFor(() => expect(result.current.state.phase).toBe('missing'));
    await act(async () => {
      await result.current.add();
    });
    expect(executeWorkItem).not.toHaveBeenCalled();

    listWorkItems.mockRejectedValueOnce(new Error('down'));
    const second = renderHook(() => useWidgetAdd('org-2', null, draft));
    await waitFor(() => expect(second.result.current.state.phase).toBe('missing'));
  });

  it('shows an already added card as added', async () => {
    listWorkItems.mockResolvedValue({ data: [row('executed')], error: null });
    const { result } = renderHook(() => useWidgetAdd('org-1', null, draft));
    await waitFor(() => expect(result.current.state.phase).toBe('added'));
  });
});
