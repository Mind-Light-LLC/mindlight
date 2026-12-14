import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TaskRow } from './TaskRow';
import { EDIT_RESOLUTION_NOTE, editPromptFor } from './taskEdit';
import type { AgentTaskRecord } from './types';

const h = vi.hoisted(() => ({
  executeWorkItem: vi.fn(),
  rejectWorkItem: vi.fn(),
}));

vi.mock('@api', () => ({
  assistantActions: {
    executeWorkItem: h.executeWorkItem,
    rejectWorkItem: h.rejectWorkItem,
  },
}));

vi.mock('@features/phil', () => ({
  accentForTab: () => '#9B59B6',
}));

const record = (over: Partial<AgentTaskRecord> = {}): AgentTaskRecord => ({
  id: 'work_item:wi-1',
  source: 'work_item',
  sourceRowId: 'wi-1',
  status: 'needs_approval',
  title: 'Create the Youth Arts grant',
  description: 'Spring cycle, due in May',
  workspaceTabId: 'grants',
  createdAt: '2026-10-10T10:00:00Z',
  updatedAt: '2026-10-10T10:05:00Z',
  resolvedAt: null,
  resolution: null,
  failureNote: null,
  conversationId: null,
  draftExecutable: true,
  canDecide: true,
  canRedraft: false,
  entityVersion: 2,
  ...over,
});

const outside = {
  kind: 'mcp_key' as const,
  keyId: 'key-1',
  keyName: 'Claude Desktop',
  actsForUserId: 'user-1',
  clientLabel: 'Claude',
};

describe('TaskRow Edit and Not now', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.rejectWorkItem.mockResolvedValue({ data: null, error: null });
  });

  it('Edit withdraws the proposal with a note, then opens Phil with the edit prompt', async () => {
    const opened: string[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ prompt: string }>).detail;
      opened.push(detail.prompt);
    };
    window.addEventListener('open-phil', listener);
    const onDecided = vi.fn();
    const row = record({ proposer: outside });
    render(<TaskRow record={row} userId="user-1" onDecided={onDecided} />);

    fireEvent.click(screen.getByRole('button', { name: /Edit with Phil/ }));

    await screen.findByText(/Withdrew "Create the Youth Arts grant"/);
    expect(h.rejectWorkItem).toHaveBeenCalledWith('wi-1', {
      note: EDIT_RESOLUTION_NOTE,
      expectedEntityVersion: 2,
    });
    expect(opened).toEqual([editPromptFor(row, 'user-1')]);
    expect(opened[0]).toContain('Proposed by Claude Desktop for you');
    expect(opened[0]).toContain('do not run it');
    expect(onDecided).toHaveBeenCalledTimes(1);
    window.removeEventListener('open-phil', listener);
  });

  it('Edit does not open Phil when the withdrawal fails', async () => {
    h.rejectWorkItem.mockResolvedValue({ data: null, error: { message: 'stale' } });
    const listener = vi.fn();
    window.addEventListener('open-phil', listener);
    render(<TaskRow record={record()} userId="user-1" onDecided={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Edit with Phil/ }));

    await screen.findByText(/Could not withdraw that proposal/);
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener('open-phil', listener);
  });

  it("names Phil as the proposer of Phil's own rows", () => {
    expect(editPromptFor(record(), 'user-1')).toContain('Phil proposed it.');
  });

  it('Not now sets the row aside without touching the record', () => {
    const onToggle = vi.fn();
    render(
      <TaskRow record={record()} userId="user-1" onDecided={vi.fn()} onToggleSetAside={onToggle} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Not now, set aside for you/ }));

    expect(onToggle).toHaveBeenCalledWith('work_item:wi-1');
    expect(h.rejectWorkItem).not.toHaveBeenCalled();
    expect(h.executeWorkItem).not.toHaveBeenCalled();
  });

  it('a set-aside row offers Bring back', () => {
    const onToggle = vi.fn();
    render(
      <TaskRow
        record={record()}
        userId="user-1"
        onDecided={vi.fn()}
        setAside
        onToggleSetAside={onToggle}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Bring back/ }));
    expect(onToggle).toHaveBeenCalledWith('work_item:wi-1');
  });

  it('a row the viewer cannot decide offers neither', () => {
    render(
      <TaskRow
        record={record({ canDecide: false })}
        userId="user-1"
        onDecided={vi.fn()}
        onToggleSetAside={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /Edit with Phil/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Not now/ })).toBeNull();
  });
});
