import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./FinanceApprovalPolicyDialog', () => ({
  default: ({ nonprofitId, onClose }: { nonprofitId: string; onClose: () => void }) => (
    <div data-testid="policy-dialog">
      <span>Dialog for {nonprofitId}</span>
      <button type="button" onClick={onClose}>
        Dismiss dialog
      </button>
    </div>
  ),
}));

import FinanceApprovalPolicyEntry from './FinanceApprovalPolicyEntry';

describe('FinanceApprovalPolicyEntry', () => {
  it('renders nothing when nonprofitId is absent', () => {
    const { container } = render(<FinanceApprovalPolicyEntry nonprofitId={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('toggles the lazy approval policy dialog open and closed', async () => {
    render(<FinanceApprovalPolicyEntry nonprofitId="np-42" />);

    const toggle = screen.getByRole('button', { name: 'Approval rules' });
    fireEvent.click(toggle);

    expect(screen.getByRole('button', { name: 'Close approval rules' })).toBeInTheDocument();
    expect(await screen.findByTestId('policy-dialog')).toHaveTextContent('Dialog for np-42');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss dialog' }));
    expect(screen.getByRole('button', { name: 'Approval rules' })).toBeInTheDocument();
    expect(screen.queryByTestId('policy-dialog')).toBeNull();
  });
});
