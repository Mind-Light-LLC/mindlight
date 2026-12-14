import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhilProgramIntakeCard } from './PhilProgramIntakeCard';
import { parseStagedCommitAction, type StagedCommitAction } from '../runtime/stagedCommitAction';

type IntakeAction = Extract<StagedCommitAction, { kind: 'program_intake' }>;

function stagedAction(): IntakeAction {
  const parsed = parseStagedCommitAction({
    kind: 'program_intake',
    action: 'program-create',
    payload: {
      name: 'Weekend Backpack Meals',
      description: 'Weekend meal backpacks packed by volunteers for three school sites.',
      category: 'food',
      status: 'planning',
    },
    missing: ['budget'],
    prose: 'A weekly food program with volunteers, sites, and supplies.',
  });
  if (!parsed || parsed.kind !== 'program_intake') throw new Error('fixture failed to parse');
  return parsed;
}

describe('PhilProgramIntakeCard', () => {
  it('renders the staged draft with its suggested tools, and rendering executes nothing', () => {
    const onApprove = vi.fn();
    render(<PhilProgramIntakeCard action={stagedAction()} allowApprove onApprove={onApprove} />);

    expect(screen.getByText('New program: Weekend Backpack Meals')).toBeTruthy();
    expect(screen.getByText('Staged for your approval')).toBeTruthy();
    // The proposer-derived tools list is on the card before any click.
    expect(screen.getByTestId('phil-program-intake-tools').textContent).toContain('Inventory');
    expect(screen.getByText('Still open: budget')).toBeTruthy();
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('approve routes the staged payload to the executor and shows the receipt', async () => {
    const onApprove = vi
      .fn()
      .mockResolvedValue({ ok: true, disabled: false, text: 'Created with its starting tools.' });
    const action = stagedAction();
    render(<PhilProgramIntakeCard action={action} allowApprove onApprove={onApprove} />);

    fireEvent.click(screen.getByTestId('phil-program-intake-approve'));
    await waitFor(() =>
      expect(screen.getByTestId('phil-program-intake-receipt').textContent).toContain(
        'Created with its starting tools.',
      ),
    );
    expect(onApprove).toHaveBeenCalledWith({ kind: 'program_intake', payload: action.payload });
  });

  it('reject dismisses without calling the executor', () => {
    const onApprove = vi.fn();
    render(<PhilProgramIntakeCard action={stagedAction()} allowApprove onApprove={onApprove} />);

    fireEvent.click(screen.getByTestId('phil-program-intake-reject'));
    expect(screen.getByTestId('phil-program-intake-rejected').textContent).toContain(
      'Nothing was written.',
    );
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('disables approval in read-only shared threads', () => {
    const onApprove = vi.fn();
    render(
      <PhilProgramIntakeCard action={stagedAction()} allowApprove={false} onApprove={onApprove} />,
    );
    const approve = screen.getByTestId('phil-program-intake-approve') as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    fireEvent.click(approve);
    expect(onApprove).not.toHaveBeenCalled();
  });
});
