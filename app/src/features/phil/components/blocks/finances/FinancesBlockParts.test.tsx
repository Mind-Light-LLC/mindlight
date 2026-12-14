import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ApprovalBar, CitedClause, FinancesActionButton } from './FinancesBlockParts';

describe('FinancesBlockParts', () => {
  it('ApprovalBar names itself, states the revision, and fires only on click', () => {
    const onApprove = vi.fn();
    render(
      <ApprovalBar
        label="Approve release"
        consequence="Moves funds."
        revision={4}
        onApprove={onApprove}
      />,
    );
    expect(screen.getByRole('group', { name: 'Needs your approval' })).toBeTruthy();
    expect(screen.getByText(/Binds to record revision 4/)).toBeTruthy();
    expect(onApprove).not.toHaveBeenCalled();
    const button = screen.getByRole('button', { name: 'Approve release' });
    expect(button.getAttribute('data-approval')).toBe('required');
    fireEvent.click(button);
    expect(onApprove).toHaveBeenCalledTimes(1);
  });

  it('ApprovalBar stays visible but disabled without a handler, and says when revision is unknown', () => {
    render(<ApprovalBar label="Approve to post" consequence="Posts." revision={null} />);
    const button = screen.getByRole('button', { name: 'Approve to post' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/Record revision unknown/)).toBeTruthy();
  });

  it('FinancesActionButton calls back and disables when unwired', () => {
    const onClick = vi.fn();
    const { rerender } = render(<FinancesActionButton label="Split" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Split' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<FinancesActionButton label="Split" />);
    expect((screen.getByRole('button', { name: 'Split' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('CitedClause quotes the clause and names its source', () => {
    render(
      <CitedClause
        term={{ source: 'Grant agreement', reference: 'Section 4.2', clause: 'May fund stipends.' }}
      />,
    );
    expect(screen.getByText(/May fund stipends\./)).toBeTruthy();
    expect(screen.getByText('Grant agreement, Section 4.2')).toBeTruthy();
  });
});
