import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhilSurfaceEditCard } from './PhilSurfaceEditCard';
import { parseStagedCommitAction, type StagedCommitAction } from '../runtime/stagedCommitAction';

type SurfaceEditAction = Extract<StagedCommitAction, { kind: 'surface_edit' }>;

function stagedAction(): SurfaceEditAction {
  const parsed = parseStagedCommitAction({
    kind: 'surface_edit',
    action: 'program-surface-edit',
    programId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    module: { type: 'inventory_catalog', title: 'Kit inventory' },
    prose: "I can add Kit inventory to this program's home.",
  });
  if (!parsed || parsed.kind !== 'surface_edit') throw new Error('fixture failed to parse');
  return parsed;
}

describe('PhilSurfaceEditCard', () => {
  it('renders the staged tool and rendering executes nothing', () => {
    const onApprove = vi.fn();
    render(<PhilSurfaceEditCard action={stagedAction()} allowApprove onApprove={onApprove} />);
    expect(screen.getByText('Add a tool: Kit inventory')).toBeTruthy();
    expect(screen.getByText('Staged for your approval')).toBeTruthy();
    expect(screen.getByTestId('phil-surface-edit-module').textContent).toContain('Inventory');
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('approve routes the staged identifiers to the executor and shows the receipt', async () => {
    const onApprove = vi.fn().mockResolvedValue({ ok: true, disabled: false, text: 'Tool added.' });
    const action = stagedAction();
    render(<PhilSurfaceEditCard action={action} allowApprove onApprove={onApprove} />);
    fireEvent.click(screen.getByTestId('phil-surface-edit-approve'));
    await waitFor(() =>
      expect(screen.getByTestId('phil-surface-edit-receipt').textContent).toContain('Tool added.'),
    );
    expect(onApprove).toHaveBeenCalledWith({
      kind: 'surface_edit',
      programId: action.programId,
      moduleType: 'inventory_catalog',
      moduleTitle: 'Kit inventory',
    });
  });

  it('reject dismisses without calling the executor', () => {
    const onApprove = vi.fn();
    render(<PhilSurfaceEditCard action={stagedAction()} allowApprove onApprove={onApprove} />);
    fireEvent.click(screen.getByTestId('phil-surface-edit-reject'));
    expect(screen.getByTestId('phil-surface-edit-rejected').textContent).toContain(
      'Nothing was written.',
    );
    expect(onApprove).not.toHaveBeenCalled();
  });
});
