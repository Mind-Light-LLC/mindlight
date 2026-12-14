import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TaxSummaryCard from './TaxSummaryCard';
import { defaultTaxYear, taxYears } from './taxYears';

const prepareTaxSummary = vi.fn();
vi.mock('./prepareTaxSummary', () => ({
  prepareTaxSummary: (...args: unknown[]) => prepareTaxSummary(...args),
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
        attrs: {
          reporting: {
            title: 'Tax summary, 2025',
            metrics: [{}, {}, {}, {}, {}, {}, {}, {}],
          },
        },
      },
    },
  };
}
const props = {
  nonprofit: ORG,
  donations: [{ amount: 10, status: 'completed', received_date: '2025-03-03' }],
  currency: 'USD',
  now: new Date('2026-09-22T12:00:00Z'),
};

beforeEach(() => {
  prepareTaxSummary.mockReset();
});

describe('taxYears', () => {
  it('offers the last five calendar years, newest first, and defaults to the last complete one', () => {
    const years = taxYears(new Date('2026-09-22T12:00:00Z'));
    expect(years.map((y) => [y.key, y.label])).toEqual([
      ['2026', '2026, to date'],
      ['2025', '2025'],
      ['2024', '2024'],
      ['2023', '2023'],
      ['2022', '2022'],
    ]);
    expect(defaultTaxYear(years)?.year).toBe(2025);
    expect(defaultTaxYear(years.slice(0, 1))?.year).toBe(2026);
  });
});

describe('TaxSummaryCard', () => {
  it('offers the tax years and names the people from Report standards', () => {
    render(<TaxSummaryCard {...props} />);
    expect(screen.getByRole('region', { name: 'Tax summary' })).toBeInTheDocument();
    expect(screen.getByText(/Prepared by A\. Rivera, reviewed by M\. Okafor/)).toBeInTheDocument();
    expect(screen.getByText('2025')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prepare tax summary' })).not.toBeDisabled();
  });

  it('prepares the chosen year and reports the saved version with its gaps', async () => {
    const user = userEvent.setup();
    prepareTaxSummary.mockResolvedValue(
      saved([
        '1 gift carries no recorded deductible amount; the deductible total counts the full gift amount for it.',
      ]),
    );
    render(<TaxSummaryCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Prepare tax summary' }));
    await waitFor(() =>
      expect(screen.getByText(/Saved version 1: Tax summary, 2025/)).toBeInTheDocument(),
    );
    const input = prepareTaxSummary.mock.calls[0][0] as {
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
      screen.getByText(/8 figures linked to records, 1 gap to read before it leaves/),
    ).toBeInTheDocument();
    expect(screen.getByText(/no recorded deductible amount/)).toBeInTheDocument();
  });

  it('opens the saved report through the door it is given, and reports a refusal', async () => {
    const user = userEvent.setup();
    const onOpenReport = vi.fn();
    prepareTaxSummary.mockResolvedValueOnce(saved());
    render(<TaxSummaryCard {...props} onOpenReport={onOpenReport} />);
    await user.click(screen.getByRole('button', { name: 'Prepare tax summary' }));
    await user.click(await screen.findByRole('button', { name: 'Open in the Studio' }));
    expect(onOpenReport).toHaveBeenCalledWith('art-4');
    prepareTaxSummary.mockRejectedValueOnce(new Error('The saved logo could not be loaded.'));
    await user.click(screen.getByRole('button', { name: 'Prepare tax summary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The saved logo could not be loaded.',
    );
    expect(screen.getByRole('button', { name: 'Prepare tax summary' })).not.toBeDisabled();
  });
});
