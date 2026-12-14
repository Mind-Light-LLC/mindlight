import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RestrictedFundsCard from './RestrictedFundsCard';

const prepareRestrictedFunds = vi.fn();
vi.mock('./prepareRestrictedFunds', () => ({
  prepareRestrictedFunds: (...args: unknown[]) => prepareRestrictedFunds(...args),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }),
}));

const ORG = {
  id: 'org-1',
  name: 'Riverbend Community Kitchen',
  fiscal_year_start_month: 7,
  report_standards: {
    preparer: { name: 'A. Rivera', title: 'Finance Manager' },
    reviewer: { name: 'M. Okafor', title: 'Treasurer' },
  },
};
function saved(issues: string[] = []) {
  return {
    issues,
    saved: {
      artifactId: 'art-3',
      nonprofitId: 'org-1',
      checkpointId: 'req-1',
      version: 1,
      savedAt: '2026-09-17T15:00:00Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: {
        type: 'doc',
        content: [],
        attrs: {
          reporting: {
            title: 'Restricted funds, Fiscal year 2027 to date',
            metrics: [{}, {}, {}, {}],
          },
        },
      },
    },
  };
}
const props = {
  nonprofit: ORG,
  transactions: [{ transaction_type: 'income', amount: 5, fund_type: 'temporarily_restricted' }],
  donations: [{ amount: 10, status: 'completed' }],
  currency: 'USD',
  now: new Date('2026-09-17T12:00:00Z'),
};

beforeEach(() => {
  prepareRestrictedFunds.mockReset();
});

describe('RestrictedFundsCard', () => {
  it('offers the fiscal periods from the organization and names the people from Report standards', () => {
    render(<RestrictedFundsCard {...props} />);
    expect(screen.getByRole('region', { name: 'Restricted funds' })).toBeInTheDocument();
    expect(screen.getByText(/Prepared by A\. Rivera, reviewed by M\. Okafor/)).toBeInTheDocument();
    expect(screen.getByText('Fiscal year 2027 to date')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prepare restricted funds' })).not.toBeDisabled();
  });

  it('prepares the chosen period and reports the saved version with its gaps', async () => {
    const user = userEvent.setup();
    prepareRestrictedFunds.mockResolvedValue(
      saved(['No releases from restriction are readable for Fiscal year 2027 to date.']),
    );
    render(<RestrictedFundsCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Prepare restricted funds' }));
    await waitFor(() =>
      expect(
        screen.getByText(/Saved version 1: Restricted funds, Fiscal year 2027 to date/),
      ).toBeInTheDocument(),
    );
    const input = prepareRestrictedFunds.mock.calls[0][0] as {
      period: { key: string; start: string };
      actorId: string;
      donations: unknown[];
    };
    expect(input.period).toMatchObject({ key: 'fy2027-to-date', start: '2026-07-01' });
    expect(input.actorId).toBe('11111111-1111-4111-8111-111111111111');
    expect(input.donations).toHaveLength(1);
    expect(
      screen.getByText(/4 figures linked to records, 1 gap to read before it leaves/),
    ).toBeInTheDocument();
    expect(screen.getByText(/No releases from restriction are readable/)).toBeInTheDocument();
  });

  it('opens the saved report through the door it is given, and reports a refusal', async () => {
    const user = userEvent.setup();
    const onOpenReport = vi.fn();
    prepareRestrictedFunds.mockResolvedValueOnce(saved());
    render(<RestrictedFundsCard {...props} onOpenReport={onOpenReport} />);
    await user.click(screen.getByRole('button', { name: 'Prepare restricted funds' }));
    await user.click(await screen.findByRole('button', { name: 'Open in the Studio' }));
    expect(onOpenReport).toHaveBeenCalledWith('art-3');
    prepareRestrictedFunds.mockRejectedValueOnce(
      new Error('The Funds register could not be read.'),
    );
    await user.click(screen.getByRole('button', { name: 'Prepare restricted funds' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The Funds register could not be read.',
    );
    expect(screen.getByRole('button', { name: 'Prepare restricted funds' })).not.toBeDisabled();
  });
});
