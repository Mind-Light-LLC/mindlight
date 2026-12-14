import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FloatingActivityRail, resolveTaskWorkspaceTab } from './FloatingActivityRail';

vi.mock('../hooks/useBackgroundActionRunner', () => ({
  useBackgroundActionRunner: () => ({ jobs: [] }),
}));

vi.mock('./BackgroundTasksTray', () => ({
  useServerTaskTray: () => ({
    rows: [
      {
        id: 'task-1',
        threadId: 'thread-1',
        workspaceTab: 'grants',
        title: 'Q3 Youth Literacy Grant Budget',
        kind: 'report',
        status: 'running',
        stepsTotal: 5,
        stepsDone: 3,
        etaSeconds: 45,
        notifyChannels: ['inbox'],
        resultSummary: null,
        needsReviewCount: 0,
        stopRequestedAt: null,
        startedAt: '2026-12-11T10:00:00Z',
        finishedAt: null,
        createdAt: '2026-12-11T10:00:00Z',
        updatedAt: '2026-12-11T10:01:00Z',
      },
      {
        id: 'task-2',
        threadId: 'thread-2',
        workspaceTab: 'financials',
        title: 'August QBO Expense Cleanup',
        kind: 'workspace',
        status: 'done',
        stepsTotal: 3,
        stepsDone: 3,
        etaSeconds: null,
        notifyChannels: ['inbox'],
        resultSummary: '18 splits staged',
        needsReviewCount: 18,
        stopRequestedAt: null,
        startedAt: '2026-12-11T09:50:00Z',
        finishedAt: '2026-12-11T09:55:00Z',
        createdAt: '2026-12-11T09:50:00Z',
        updatedAt: '2026-12-11T09:55:00Z',
      },
    ],
    dismiss: vi.fn(),
  }),
}));

vi.mock('./blocks/backgroundTask/backgroundTaskSupport', () => ({
  WithFollowPath: ({ children }: { children: (follow: (path: string) => void) => JSX.Element }) =>
    children(vi.fn()),
}));

describe('FloatingActivityRail', () => {
  it('infers workspace tab from explicit column or fallback kind/title', () => {
    expect(resolveTaskWorkspaceTab({ workspaceTab: 'donors', kind: 'report', title: 'Any' })).toBe(
      'donors',
    );
    expect(
      resolveTaskWorkspaceTab({ workspaceTab: null, kind: 'report', title: 'QBO cleanup' }),
    ).toBe('financials');
  });

  it('keeps Home at top, offers Back to previous workspace and New chat, and fans semicircle on hover', () => {
    const setActiveTab = vi.fn();
    const onNewChat = vi.fn();

    render(
      <FloatingActivityRail
        activeTab="home"
        previousWorkspaceTab="grants"
        setActiveTab={setActiveTab}
        onNewChat={onNewChat}
      />,
    );

    const rail = screen.getByTestId('floating-activity-rail');
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to Grants' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New Phil chat' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Grants' }));
    expect(setActiveTab).toHaveBeenCalledWith('grants');

    fireEvent.click(screen.getByRole('button', { name: 'New Phil chat' }));
    expect(onNewChat).toHaveBeenCalledTimes(1);

    // Semicircle fans out on hover
    expect(screen.queryByRole('list', { name: 'Active activities' })).toBeNull();
    fireEvent.mouseEnter(rail);
    expect(screen.getByRole('list', { name: 'Active activities' })).toBeTruthy();
    expect(screen.getByText('Approve')).toBeTruthy();
    expect(screen.getByText('Q3 Youth Literacy Grant Budget')).toBeTruthy();

    fireEvent.mouseLeave(rail);
    expect(screen.queryByRole('list', { name: 'Active activities' })).toBeNull();
  });
});
