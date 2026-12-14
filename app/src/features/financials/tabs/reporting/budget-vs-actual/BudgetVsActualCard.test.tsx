import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BudgetVsActualCard from './BudgetVsActualCard';

const prepareBudgetVsActual = vi.fn();
vi.mock('./prepareBudgetVsActual', () => ({
  prepareBudgetVsActual: (...args: unknown[]) => prepareBudgetVsActual(...args),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }),
}));

const ORG = {
  id: 'org-1',
  name: 'Riverbend Community Kitchen',
  report_standards: {
    preparer: { name: 'A. Rivera', title: 'Finance Manager' },
    reviewer: { name: 'M. Okafor', title: 'Treasurer' },
  },
};

function saved(issues: string[] = []) {
  return {
    issues,
    saved: {
      artifactId: 'art-2',
      nonprofitId: 'org-1',
      checkpointId: 'req-1',
      version: 1,
      savedAt: '2026-09-17T06:00:00Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: {
        type: 'doc',
        content: [],
        attrs: {
          reporting: {
            title: 'Budget vs Actual, 2026-01-01 to 2026-12-31',
            metrics: [{}, {}, {}],
          },
        },
      },
    },
  };
}

const props = {
  nonprofit: ORG,
  transactions: [{ id: 't1', transaction_type: 'expense', amount: -5 }],
  currency: 'USD',
};

beforeEach(() => {
  prepareBudgetVsActual.mockReset();
});

describe('BudgetVsActualCard', () => {
  it('names the preparer and reviewer from Report standards and offers the preparation', () => {
    render(<BudgetVsActualCard {...props} />);
    expect(screen.getByRole('region', { name: 'Budget vs Actual' })).toBeInTheDocument();
    expect(screen.getByText(/Prepared by A\. Rivera, reviewed by M\. Okafor/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prepare Budget vs Actual' })).not.toBeDisabled();
  });

  it('prepares from the active budget and reports the saved version with its gaps', async () => {
    const user = userEvent.setup();
    prepareBudgetVsActual.mockResolvedValue(
      saved(['1 expense in the period is not coded to a program and sits on their own row.']),
    );
    render(<BudgetVsActualCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Prepare Budget vs Actual' }));
    await waitFor(() =>
      expect(screen.getByText(/Saved version 1: Budget vs Actual, 2026-01-01/)).toBeInTheDocument(),
    );
    const input = prepareBudgetVsActual.mock.calls[0][0] as {
      actorId: string;
      currency: string;
      transactions: unknown[];
    };
    expect(input.actorId).toBe('11111111-1111-4111-8111-111111111111');
    expect(input.currency).toBe('USD');
    expect(input.transactions).toHaveLength(1);
    expect(
      screen.getByText(/3 figures linked to records, 1 gap to read before it leaves/),
    ).toBeInTheDocument();
    expect(screen.getByText(/not coded to a program/)).toBeInTheDocument();
  });

  it('opens the saved report through the door it is given', async () => {
    const user = userEvent.setup();
    const onOpenReport = vi.fn();
    prepareBudgetVsActual.mockResolvedValue(saved());
    render(<BudgetVsActualCard {...props} onOpenReport={onOpenReport} />);
    await user.click(screen.getByRole('button', { name: 'Prepare Budget vs Actual' }));
    await user.click(await screen.findByRole('button', { name: 'Open in the Studio' }));
    expect(onOpenReport).toHaveBeenCalledWith('art-2');
  });

  it('says there is no active budget when the preparation refuses, and lets the person try again', async () => {
    const user = userEvent.setup();
    prepareBudgetVsActual.mockRejectedValueOnce(
      new Error('There is no active budget. Plan the year in Programs, then prepare this report.'),
    );
    render(<BudgetVsActualCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Prepare Budget vs Actual' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There is no active budget.');
    expect(screen.getByRole('button', { name: 'Prepare Budget vs Actual' })).not.toBeDisabled();
  });
});
