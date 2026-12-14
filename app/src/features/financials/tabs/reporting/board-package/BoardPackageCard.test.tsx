import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BoardPackageCard from './BoardPackageCard';

const prepareBoardPackage = vi.fn();
vi.mock('./prepareBoardPackage', () => ({
  prepareBoardPackage: (...args: unknown[]) => prepareBoardPackage(...args),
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
      artifactId: 'art-1',
      nonprofitId: 'org-1',
      checkpointId: 'req-1',
      version: 1,
      savedAt: '2026-09-15T16:00:00Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: {
        type: 'doc',
        content: [],
        attrs: {
          reporting: { title: 'Board package, August 2026', metrics: [{}, {}, {}, {}, {}] },
        },
      },
    },
  };
}

const props = {
  nonprofit: ORG,
  transactions: [{ id: 't1', transaction_type: 'expense', amount: -5 }],
  donations: [],
  cash: { balance: 184320, asOf: '2026-09-15', currency: 'USD' },
  now: new Date('2026-09-15T12:00:00Z'),
};

beforeEach(() => {
  prepareBoardPackage.mockReset();
});

describe('BoardPackageCard', () => {
  it('offers the last completed months and names the preparer and reviewer from Report standards', () => {
    render(<BoardPackageCard {...props} />);
    expect(screen.getByRole('region', { name: 'Board package' })).toBeInTheDocument();
    expect(screen.getByText(/Prepared by A\. Rivera, reviewed by M\. Okafor/)).toBeInTheDocument();
    expect(screen.getByText('August 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prepare board package' })).not.toBeDisabled();
  });

  it('points at Report standards when nobody is named', () => {
    render(<BoardPackageCard {...props} nonprofit={{ id: 'org-1', name: 'Riverbend' }} />);
    expect(screen.getByText(/Name who prepares and reviews in Settings/)).toBeInTheDocument();
  });

  it('prepares the chosen month and reports the saved version with its gaps', async () => {
    const user = userEvent.setup();
    prepareBoardPackage.mockResolvedValue(
      saved(['No bank balance is connected, so cash on hand is not stated.']),
    );
    render(<BoardPackageCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Prepare board package' }));
    await waitFor(() =>
      expect(screen.getByText(/Saved version 1: Board package, August 2026/)).toBeInTheDocument(),
    );
    expect(prepareBoardPackage).toHaveBeenCalledTimes(1);
    const input = prepareBoardPackage.mock.calls[0][0] as {
      month: { key: string };
      actorId: string;
      cash: { balance: number };
    };
    expect(input.month.key).toBe('2026-08');
    expect(input.actorId).toBe('11111111-1111-4111-8111-111111111111');
    expect(input.cash.balance).toBe(184320);
    expect(
      screen.getByText(/5 figures linked to records, 1 gap to read before it leaves/),
    ).toBeInTheDocument();
    expect(screen.getByText(/No bank balance is connected/)).toBeInTheDocument();
    expect(screen.getByText(/Open it from the Grant reports list/)).toBeInTheDocument();
  });

  it('opens the saved package through the door it is given', async () => {
    const user = userEvent.setup();
    const onOpenReport = vi.fn();
    prepareBoardPackage.mockResolvedValue(saved());
    render(<BoardPackageCard {...props} onOpenReport={onOpenReport} />);
    await user.click(screen.getByRole('button', { name: 'Prepare board package' }));
    await user.click(await screen.findByRole('button', { name: 'Open in the Studio' }));
    expect(onOpenReport).toHaveBeenCalledWith('art-1');
  });

  it('reports a failed preparation and lets the person try again', async () => {
    const user = userEvent.setup();
    prepareBoardPackage.mockRejectedValueOnce(
      new Error('The saved report could not be confirmed.'),
    );
    render(<BoardPackageCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Prepare board package' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The saved report could not be confirmed.',
    );
    expect(screen.getByRole('button', { name: 'Prepare board package' })).not.toBeDisabled();
  });

  it('describes and forwards recorded fund balances when cash.source is fund_register', async () => {
    const user = userEvent.setup();
    prepareBoardPackage.mockResolvedValue(saved());
    render(
      <BoardPackageCard
        {...props}
        cash={{ balance: 12000, asOf: null, currency: 'USD', source: 'fund_register' }}
      />,
    );
    expect(screen.getByText(/gifts and recorded fund balances into/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Prepare board package' }));
    await waitFor(() => expect(prepareBoardPackage).toHaveBeenCalledTimes(1));
    const input = prepareBoardPackage.mock.calls[0][0] as {
      cash: { balance: number; source?: string };
    };
    expect(input.cash).toMatchObject({ balance: 12000, source: 'fund_register' });
  });
});
