import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { GrantApplicationMilestone } from '@api';
import type { RosterRow } from '../../hooks/usePortfolioData';

/**
 * TimelinePanel is the data-backed milestone list. These tests mock the
 * milestones hook so they exercise the panel's render, empty/loading/error
 * states, the add-milestone interaction, status change, owner assignment, and the
 * honest former-member owner state, without needing a live query client.
 */

const hookState: {
  milestones: GrantApplicationMilestone[];
  loading: boolean;
  error: string | null;
  saving: boolean;
  create: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  reorder: ReturnType<typeof vi.fn>;
} = {
  milestones: [],
  loading: false,
  error: null,
  saving: false,
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  reorder: vi.fn(),
};

vi.mock('../../hooks/useGrantMilestones', () => ({
  useGrantMilestones: () => ({
    milestones: hookState.milestones,
    loading: hookState.loading,
    error: hookState.error,
    saving: hookState.saving,
    refetch: vi.fn(),
    create: hookState.create,
    update: hookState.update,
    remove: hookState.remove,
    reorder: hookState.reorder,
  }),
}));

import TimelinePanel from './TimelinePanel';

function milestone(overrides: Partial<GrantApplicationMilestone> = {}): GrantApplicationMilestone {
  return {
    id: 'm1',
    nonprofit_id: 'org',
    application_id: 'app1',
    title: 'Draft narrative',
    description: null,
    due_date: '2026-07-01',
    owner_profile_id: null,
    status: 'pending',
    source: 'human',
    work_item_id: null,
    sort_order: 0,
    created_by: 'me',
    created_at: '2026-06-01T00:00:00Z',
    updated_at: '2026-06-01T00:00:00Z',
    ...overrides,
  };
}

function roster(): RosterRow[] {
  return [
    {
      id: 'tm1',
      profile_id: 'p1',
      role: 'Grant Writer',
      status: 'active',
      profiles: { display_name: 'Ada Lovelace', avatar_url: null },
    } as RosterRow,
  ];
}

beforeEach(() => {
  hookState.milestones = [];
  hookState.loading = false;
  hookState.error = null;
  hookState.saving = false;
  hookState.create = vi.fn().mockResolvedValue(undefined);
  hookState.update = vi.fn().mockResolvedValue(undefined);
  hookState.remove = vi.fn().mockResolvedValue(undefined);
  hookState.reorder = vi.fn().mockResolvedValue(undefined);
});

describe('TimelinePanel', () => {
  it('renders the honest empty state when there are no milestones', () => {
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    expect(screen.getByRole('heading', { name: 'Timeline' })).toBeInTheDocument();
    expect(screen.getByText(/No milestones yet\. Add the first one above\./i)).toBeInTheDocument();
  });

  it('shows the loading state', () => {
    hookState.loading = true;
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    expect(screen.getByText(/Loading milestones/i)).toBeInTheDocument();
  });

  it('shows the error state', () => {
    hookState.error = 'boom';
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Could not load milestones: boom/i);
  });

  it('lists milestones with their owner resolved from the roster', () => {
    hookState.milestones = [milestone({ owner_profile_id: 'p1' })];
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    expect(screen.getByRole('listitem')).toHaveTextContent('Draft narrative');
    // Owner is a CustomSelect (button + menu), not a native <select>: assert the
    // trigger's displayed text rather than a native `.value`.
    expect(screen.getByLabelText('Owner for Draft narrative')).toHaveTextContent('Ada Lovelace');
  });

  it('validates an empty title without calling create', async () => {
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    fireEvent.submit(screen.getByRole('form', { name: 'Add milestone' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Add a title/i);
    expect(hookState.create).not.toHaveBeenCalled();
  });

  /**
   * Explicit timeout, and the measurements that justify it.
   *
   * This test drives EIGHT fireEvents through two custom widgets (the DatePicker
   * opens, then year select, option, month select, option, day; then the
   * CustomSelect opens and picks an owner). Each one is a real React re-render
   * with a portalled menu mount, so the cost is genuine work rather than a wait
   * that could be removed.
   *
   * Measured on 2026-08-18: 1600ms alone, 3858ms in a feature-scoped run, and
   * 7656ms inside a full `cell:land` (280 files concurrent), where it exceeded
   * the 5000ms default and rolled the merge back. The variance is contention,
   * not a hang: the work is the same every time.
   *
   * 20s is chosen to be well clear of contention while still failing fast on a
   * real hang. It is NOT a way to hide a slowdown: if this test starts costing
   * seconds ALONE, that is a regression in the DatePicker or CustomSelect render
   * path and the number here should not be raised again to accommodate it.
   */
  it('adds a milestone with title, due date, and owner', { timeout: 20_000 }, async () => {
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    fireEvent.change(screen.getByLabelText('Milestone title'), {
      target: { value: 'Submit budget' },
    });

    // Due date is a custom DatePicker (button + calendar), not a native
    // <input type="date">: open it, jump the month/year selects to the target
    // month, then click the day.
    fireEvent.click(screen.getByLabelText('Milestone due date'));
    fireEvent.click(screen.getByLabelText('Year'));
    fireEvent.click(screen.getByRole('option', { name: '2026' }));
    fireEvent.click(screen.getByLabelText('Month'));
    fireEvent.click(screen.getByRole('option', { name: 'August' }));
    fireEvent.click(screen.getByRole('button', { name: '1', exact: true }));

    // Owner is a CustomSelect (button + menu), not a native <select>: open it,
    // then pick the option.
    fireEvent.click(screen.getByLabelText('Milestone owner'));
    fireEvent.click(screen.getByRole('option', { name: 'Ada Lovelace' }));

    fireEvent.submit(screen.getByRole('form', { name: 'Add milestone' }));
    await waitFor(() => expect(hookState.create).toHaveBeenCalledTimes(1));
    expect(hookState.create).toHaveBeenCalledWith({
      title: 'Submit budget',
      due_date: '2026-08-01',
      owner_profile_id: 'p1',
      sort_order: 0,
    });
  });

  it('changes a milestone status through the row control (edit)', () => {
    hookState.milestones = [milestone()];
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    // Status is a CustomSelect (button + menu), not a native <select>: open it,
    // then pick the option, rather than firing a native change event.
    fireEvent.click(screen.getByLabelText('Status for Draft narrative'));
    fireEvent.click(screen.getByRole('option', { name: 'Done' }));
    expect(hookState.update).toHaveBeenCalledWith('m1', { status: 'done' });
  });

  it('assigns an owner through the row dropdown', () => {
    hookState.milestones = [milestone()];
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    fireEvent.click(screen.getByLabelText('Owner for Draft narrative'));
    fireEvent.click(screen.getByRole('option', { name: 'Ada Lovelace' }));
    expect(hookState.update).toHaveBeenCalledWith('m1', { owner_profile_id: 'p1' });
  });

  it('renders an honest former-member owner state when the owner left the roster', () => {
    hookState.milestones = [milestone({ owner_profile_id: 'ghost' })];
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    // The dropdown surfaces the former-member option for the orphaned owner id.
    expect(screen.getByText(/former member/i)).toBeInTheDocument();
  });

  it('reorders milestones by reindexing sort_order when Move later is clicked', () => {
    hookState.milestones = [
      milestone({ id: 'm1', title: 'Draft narrative', sort_order: 0 }),
      milestone({ id: 'm2', title: 'Submit budget', sort_order: 1 }),
    ];
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Draft narrative later' }));
    expect(hookState.reorder).toHaveBeenCalledWith([
      { id: 'm2', sort_order: 0 },
      { id: 'm1', sort_order: 1 },
    ]);
  });

  it('disables Move later on the last milestone so it cannot reorder past the end', () => {
    hookState.milestones = [
      milestone({ id: 'm1', title: 'Draft narrative', sort_order: 0 }),
      milestone({ id: 'm2', title: 'Submit budget', sort_order: 1 }),
    ];
    render(<TimelinePanel applicationId="app1" nonprofitId="org" roster={roster()} />);
    expect(screen.getByRole('button', { name: 'Move Submit budget later' })).toBeDisabled();
    expect(hookState.reorder).not.toHaveBeenCalled();
  });
});
