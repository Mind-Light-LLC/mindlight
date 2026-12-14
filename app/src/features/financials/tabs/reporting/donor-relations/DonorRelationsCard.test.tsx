import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DonorRelationsCard from './DonorRelationsCard';

const prepareDonorRelations = vi.fn();
vi.mock('./prepareDonorRelations', () => ({
  prepareDonorRelations: (...args: unknown[]) => prepareDonorRelations(...args),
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
      artifactId: 'art-4',
      nonprofitId: 'org-1',
      checkpointId: 'req-1',
      version: 1,
      savedAt: '2026-09-22T15:00:00Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: {
        type: 'doc',
        content: [],
        attrs: { reporting: { title: 'Donor relations, 2025', metrics: [{}, {}, {}, {}, {}, {}] } },
      },
    },
  };
}
const props = {
  nonprofit: ORG,
  donations: [
    { donor_name: 'Ana Rivera', amount: 10, status: 'completed', received_date: '2025-03-01' },
  ],
  currency: 'USD',
  now: new Date('2026-09-22T12:00:00Z'),
};

beforeEach(() => {
  prepareDonorRelations.mockReset();
});

describe('DonorRelationsCard', () => {
  it('offers the last five calendar years and names the people from Report standards', () => {
    render(<DonorRelationsCard {...props} />);
    expect(screen.getByRole('region', { name: 'Donor relations report' })).toBeInTheDocument();
    expect(screen.getByText(/Prepared by A\. Rivera, reviewed by M\. Okafor/)).toBeInTheDocument();
    expect(screen.getByText('2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prepare donor report' })).not.toBeDisabled();
  });

  it('prepares the chosen year and reports the saved version with its gaps', async () => {
    const user = userEvent.setup();
    prepareDonorRelations.mockResolvedValue(saved(['No gifts were recorded for 2025.']));
    render(<DonorRelationsCard {...props} />);
    await user.click(screen.getByText('2026'));
    await user.click(await screen.findByRole('option', { name: '2025' }));
    await user.click(screen.getByRole('button', { name: 'Prepare donor report' }));
    await waitFor(() =>
      expect(screen.getByText(/Saved version 1: Donor relations, 2025/)).toBeInTheDocument(),
    );
    const input = prepareDonorRelations.mock.calls[0][0] as {
      year: number;
      actorId: string;
      donations: unknown[];
      currency: string;
    };
    expect(input.year).toBe(2025);
    expect(input.actorId).toBe('11111111-1111-4111-8111-111111111111');
    expect(input.donations).toHaveLength(1);
    expect(input.currency).toBe('USD');
    expect(
      screen.getByText(/6 figures linked to records, 1 gap to read before it leaves/),
    ).toBeInTheDocument();
    expect(screen.getByText(/No gifts were recorded for 2025/)).toBeInTheDocument();
  });

  it('opens the saved report through the door it is given, and reports a refusal', async () => {
    const user = userEvent.setup();
    const onOpenReport = vi.fn();
    prepareDonorRelations.mockResolvedValueOnce(saved());
    render(<DonorRelationsCard {...props} onOpenReport={onOpenReport} />);
    await user.click(screen.getByRole('button', { name: 'Prepare donor report' }));
    await user.click(await screen.findByRole('button', { name: 'Open in the Studio' }));
    expect(onOpenReport).toHaveBeenCalledWith('art-4');
    prepareDonorRelations.mockRejectedValueOnce(new Error('The saved logo could not be loaded.'));
    await user.click(screen.getByRole('button', { name: 'Prepare donor report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The saved logo could not be loaded.',
    );
    expect(screen.getByRole('button', { name: 'Prepare donor report' })).not.toBeDisabled();
  });
});
