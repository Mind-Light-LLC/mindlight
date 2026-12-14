import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MilestoneRow, { type MilestoneOwnerView } from './MilestoneRow';
import type { GrantApplicationMilestone } from '@api';

/**
 * MilestoneRow is a pure presentational row: title, a due-date countdown, owner
 * (assigned / unassigned / former member), a status control, an owner dropdown,
 * and a remove control. These tests assert render and the edit callbacks.
 */

function milestone(overrides: Partial<GrantApplicationMilestone> = {}): GrantApplicationMilestone {
  return {
    id: 'm1',
    nonprofit_id: 'org',
    application_id: 'app1',
    title: 'Draft narrative',
    description: 'First pass of the program section',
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

const ownerOptions = [{ profileId: 'p1', name: 'Ada Lovelace' }];

function renderRow(
  overrides: Partial<GrantApplicationMilestone> = {},
  owner: MilestoneOwnerView = { name: null, former: false },
  position: { isFirst?: boolean; isLast?: boolean } = {},
) {
  const onPatch = vi.fn();
  const onRemove = vi.fn();
  const onMoveUp = vi.fn();
  const onMoveDown = vi.fn();
  render(
    <ul>
      <MilestoneRow
        milestone={milestone(overrides)}
        owner={owner}
        ownerOptions={ownerOptions}
        isFirst={position.isFirst}
        isLast={position.isLast}
        onPatch={onPatch}
        onRemove={onRemove}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
      />
    </ul>,
  );
  return { onPatch, onRemove, onMoveUp, onMoveDown };
}

describe('MilestoneRow', () => {
  it('renders the title and description', () => {
    renderRow();
    expect(screen.getByText('Draft narrative')).toBeInTheDocument();
    expect(screen.getByText('First pass of the program section')).toBeInTheDocument();
  });

  it('shows Unassigned when there is no owner', () => {
    renderRow();
    // Owner is a CustomSelect (button + menu), not a native <select>: assert the
    // trigger's displayed text rather than a native `.value`.
    expect(screen.getByLabelText('Owner for Draft narrative')).toHaveTextContent('Unassigned');
  });

  it('shows the assigned owner', () => {
    renderRow({ owner_profile_id: 'p1' }, { name: 'Ada Lovelace', former: false });
    expect(screen.getByLabelText('Owner for Draft narrative')).toHaveTextContent('Ada Lovelace');
  });

  it('renders an honest former-member owner state', () => {
    renderRow({ owner_profile_id: 'ghost' }, { name: null, former: true });
    expect(screen.getByText(/former member/i)).toBeInTheDocument();
  });

  it('calls onPatch with the new status (edit)', () => {
    const { onPatch } = renderRow();
    // Status is a CustomSelect (button + menu), not a native <select>: open it,
    // then pick the option, rather than firing a native change event.
    fireEvent.click(screen.getByLabelText('Status for Draft narrative'));
    fireEvent.click(screen.getByRole('option', { name: 'In progress' }));
    expect(onPatch).toHaveBeenCalledWith('m1', { status: 'in_progress' });
  });

  it('calls onPatch with the new owner assignment', () => {
    const { onPatch } = renderRow();
    fireEvent.click(screen.getByLabelText('Owner for Draft narrative'));
    fireEvent.click(screen.getByRole('option', { name: 'Ada Lovelace' }));
    expect(onPatch).toHaveBeenCalledWith('m1', { owner_profile_id: 'p1' });
  });

  it('clears the owner assignment to null', () => {
    const { onPatch } = renderRow(
      { owner_profile_id: 'p1' },
      { name: 'Ada Lovelace', former: false },
    );
    fireEvent.click(screen.getByLabelText('Owner for Draft narrative'));
    fireEvent.click(screen.getByRole('option', { name: 'Unassigned' }));
    expect(onPatch).toHaveBeenCalledWith('m1', { owner_profile_id: null });
  });

  it('calls onRemove when the remove control is clicked', () => {
    const { onRemove } = renderRow();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Draft narrative' }));
    expect(onRemove).toHaveBeenCalledWith('m1');
  });

  it('shows an overdue countdown label for a past due date', () => {
    renderRow({ due_date: '2000-01-01' });
    expect(screen.getByLabelText(/Due:.*overdue/i)).toBeInTheDocument();
  });

  it('calls onMoveUp when the Move earlier control is clicked', () => {
    const { onMoveUp } = renderRow();
    fireEvent.click(screen.getByRole('button', { name: 'Move Draft narrative earlier' }));
    expect(onMoveUp).toHaveBeenCalledWith('m1');
  });

  it('calls onMoveDown when the Move later control is clicked', () => {
    const { onMoveDown } = renderRow();
    fireEvent.click(screen.getByRole('button', { name: 'Move Draft narrative later' }));
    expect(onMoveDown).toHaveBeenCalledWith('m1');
  });

  it('disables Move earlier for the first row', () => {
    renderRow({}, { name: null, former: false }, { isFirst: true });
    expect(screen.getByRole('button', { name: 'Move Draft narrative earlier' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Draft narrative later' })).toBeEnabled();
  });

  it('disables Move later for the last row', () => {
    renderRow({}, { name: null, former: false }, { isLast: true });
    expect(screen.getByRole('button', { name: 'Move Draft narrative later' })).toBeDisabled();
  });
});
