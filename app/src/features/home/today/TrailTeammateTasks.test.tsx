import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { TrailTeammateTasks } from './TrailTeammateTasks';
import { memberTasksApi } from '@api';

const h = vi.hoisted(() => ({
  result: { data: [] as unknown[], error: null as { message: string } | null },
}));

vi.mock('@api', () => ({
  memberTasksApi: {
    listAssignedToMe: vi.fn(async () => h.result),
  },
}));

const teammateRow = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  nonprofit_id: 'org-1',
  assigner_profile_id: 'mate-1',
  assignee_profile_id: 'me-1',
  title: 'Draft the LOI',
  body: 'Due Friday. Please send it over.',
  status: 'open',
  source: 'manual',
  work_item_id: null,
  due_date: null,
  priority: 'medium',
  created_at: '2026-07-22T10:00:00Z',
  updated_at: '2026-07-22T10:00:00Z',
  completed_at: null,
  ...over,
});

describe('TrailTeammateTasks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.result = { data: [], error: null };
  });

  it('renders assigned tasks as a From your team group and reports the count', async () => {
    h.result = { data: [teammateRow()], error: null };
    const onCountChange = vi.fn();
    render(<TrailTeammateTasks nonprofitId="org-1" onCountChange={onCountChange} />);

    expect(await screen.findByText('Draft the LOI')).toBeInTheDocument();
    expect(screen.getByText('From your team')).toBeInTheDocument();
    expect(screen.getByText('From a teammate')).toBeInTheDocument();
    // The body is clamped to its first sentence for the row subtitle.
    expect(screen.getByText('Due Friday.')).toBeInTheDocument();
    await waitFor(() => expect(onCountChange).toHaveBeenLastCalledWith(1));
  });

  it('renders nothing and reports zero when the viewer has no assigned tasks', async () => {
    const onCountChange = vi.fn();
    const { container } = render(
      <TrailTeammateTasks nonprofitId="org-1" onCountChange={onCountChange} />,
    );

    await waitFor(() => expect(memberTasksApi.listAssignedToMe).toHaveBeenCalled());
    expect(container.querySelector('section')).toBeNull();
    expect(screen.queryByText('From your team')).not.toBeInTheDocument();
    expect(onCountChange).toHaveBeenLastCalledWith(0);
  });

  it('fails soft to empty when the read errors, never a fabricated placeholder', async () => {
    h.result = { data: [], error: { message: 'boom' } };
    const onCountChange = vi.fn();
    const { container } = render(
      <TrailTeammateTasks nonprofitId="org-1" onCountChange={onCountChange} />,
    );

    await waitFor(() => expect(memberTasksApi.listAssignedToMe).toHaveBeenCalled());
    expect(container.querySelector('section')).toBeNull();
    expect(onCountChange).toHaveBeenLastCalledWith(0);
  });
});
