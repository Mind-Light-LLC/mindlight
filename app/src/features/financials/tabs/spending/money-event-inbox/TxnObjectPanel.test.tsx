import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import TxnObjectPanel from './TxnObjectPanel';

const base = {
  id: 't1',
  amount: 318.64,
  source: 'plaid',
  created_at: '2026-08-27T06:14:00Z',
};

describe('TxnObjectPanel', () => {
  it('shows all five path steps, with gaps stated as questions', () => {
    render(<TxnObjectPanel txn={base} />);
    const path = screen.getByLabelText(/where this money came from/i);
    expect(within(path).getByText('Bank feed')).toBeInTheDocument();
    // The three coding gaps are visible as things to do, not as blanks.
    expect(within(path).getByText(/set what this money may pay for/i)).toBeInTheDocument();
    expect(within(path).getByText(/attribute this to a program/i)).toBeInTheDocument();
    expect(
      within(path).getByText(/code this program, management or fundraising/i),
    ).toBeInTheDocument();
  });

  it('never renders an approver id', () => {
    render(
      <TxnObjectPanel
        txn={{ ...base, approved_at: '2026-08-29T09:00:00Z', approved_by: 'uuid-abc-123' }}
      />,
    );
    expect(screen.queryByText(/uuid-abc-123/)).not.toBeInTheDocument();
    expect(screen.getByText(/approved by someone on the team/i)).toBeInTheDocument();
  });

  it('resolves a program name when it can, and says so when it cannot', () => {
    const { unmount } = render(
      <TxnObjectPanel txn={{ ...base, program_id: 'p1' }} programName={() => 'After-School'} />,
    );
    expect(screen.getByText('After-School')).toBeInTheDocument();
    unmount();

    render(<TxnObjectPanel txn={{ ...base, program_id: 'p-gone' }} programName={() => null} />);
    // Not "attribute this to a program": the attribution exists, the lookup failed.
    expect(screen.getByText('Program not found')).toBeInTheDocument();
    expect(screen.queryByText(/attribute this to a program/i)).not.toBeInTheDocument();
  });

  it('says nothing is recorded rather than drawing an empty timeline', () => {
    render(<TxnObjectPanel txn={{ id: 't2' }} />);
    expect(screen.getByText(/nothing is recorded about when this arrived/i)).toBeInTheDocument();
  });

  it('renders a real timestamp rather than Invalid Date', () => {
    render(<TxnObjectPanel txn={{ ...base, matched_at: 'not-a-date' }} />);
    expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument();
  });
});
