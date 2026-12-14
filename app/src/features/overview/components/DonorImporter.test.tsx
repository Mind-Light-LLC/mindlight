import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DonorImporter, { CSV_IMPORT_BATCH_SIZE } from './DonorImporter';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getSalesforceConnection: vi.fn(),
  salesforceSync: vi.fn(),
}));

vi.mock('@api', () => ({
  api: {
    invoke: mocks.invoke,
  },
  integrationsApi: {
    getSalesforceConnection: mocks.getSalesforceConnection,
    salesforceSync: mocks.salesforceSync,
  },
}));

function buildSyntheticCsv(rowCount: number, uniqueDonorCount: number): string {
  const header = 'First Name,Last Name,Email Address,Gift Amount,Gift Date,Gift ID';
  const lines = [header];
  for (let i = 0; i < rowCount; i += 1) {
    const donorIndex = (i % uniqueDonorCount) + 1;
    const day = String((i % 28) + 1).padStart(2, '0');
    const month = String(((i >> 5) % 12) + 1).padStart(2, '0');
    lines.push(
      `Donor${donorIndex},Family${donorIndex},donor${donorIndex}@narika.example.org,${25 + (i % 50)},2026-${month}-${day},GIFT-${i + 1}`,
    );
  }
  return lines.join('\n');
}

function selectCsvFile(_container: HTMLElement, csvText: string, fileName = 'donors.csv') {
  const inputs = document.querySelectorAll('input[type="file"]');
  const input = (inputs[inputs.length - 1] ?? null) as HTMLInputElement | null;
  if (!input) throw new Error('Expected CSV file input in DonorImporter');
  const file = new File([csvText], fileName, { type: 'text/csv' });
  fireEvent.change(input, { target: { files: [file] } });
}

describe('DonorImporter', () => {
  const onClose = vi.fn();
  const onTotalImported = vi.fn();

  beforeEach(() => {
    mocks.invoke.mockReset();
    mocks.getSalesforceConnection.mockReset().mockResolvedValue({ data: [] });
    mocks.salesforceSync.mockReset();
    onClose.mockReset();
    onTotalImported.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to CSV upload mode when opened without a connected CRM', async () => {
    const { container } = render(
      <DonorImporter
        isOpen
        onClose={onClose}
        nonprofitId="np-narika"
        onTotalImported={onTotalImported}
      />,
    );

    await waitFor(() => {
      expect(mocks.getSalesforceConnection).toHaveBeenCalledWith('np-narika');
    });
    expect(screen.getByText('Drop CSV file here')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: 'Import Donor List' });
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
    expect(dialog.style.background).toContain('var(--ml-color-surface-card');
    expect(dialog.style.overflowY).toBe('auto');
    expect(document.body.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('sends a small CSV (<= 200 rows) in a single finance-orchestrator call', async () => {
    mocks.invoke.mockResolvedValueOnce({
      data: { metrics: { successful: 12 } },
      error: null,
    });

    const { container } = render(
      <DonorImporter
        isOpen
        onClose={onClose}
        nonprofitId="np-narika"
        onTotalImported={onTotalImported}
      />,
    );

    selectCsvFile(container, buildSyntheticCsv(12, 5));

    const reviewBtn = await screen.findByRole('button', { name: /review import/i });
    fireEvent.click(reviewBtn);

    const confirmBtn = await screen.findByRole('button', { name: /import 12 gifts/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText('Import Successful')).toBeInTheDocument();
    });

    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledWith(
      'finance-orchestrator',
      expect.objectContaining({
        provider: 'manual-csv',
        nonprofit_id: 'np-narika',
        payload_type: 'donation',
        payloads: expect.any(Array),
      }),
    );
    const firstCallPayloads = (mocks.invoke.mock.calls[0][1] as { payloads: unknown[] }).payloads;
    expect(firstCallPayloads).toHaveLength(12);
    expect(document.body.textContent?.replace(/\s+/g, ' ')).toContain('12 gifts from 5 donors');
    expect(onTotalImported).toHaveBeenCalledTimes(1);
  });

  it('chunks a 1,000-row CSV into 5 batches of 200 and aggregates giftsAccepted and deduplicated donorCount', async () => {
    expect(CSV_IMPORT_BATCH_SIZE).toBe(200);

    // Simulate 5 sequential Edge responses; batch 3 reports 198 accepted, batch 5 omits metrics
    // to prove the chunk.length fallback works per batch as well.
    const batchAccepted = [200, 200, 198, 200, undefined];
    for (const accepted of batchAccepted) {
      mocks.invoke.mockResolvedValueOnce({
        data: accepted === undefined ? {} : { metrics: { successful: accepted } },
        error: null,
      });
    }

    const { container } = render(
      <DonorImporter
        isOpen
        onClose={onClose}
        nonprofitId="np-narika"
        onTotalImported={onTotalImported}
      />,
    );

    // 1,000 gifts across 250 distinct donors (4 gifts per donor across multiple chunks).
    selectCsvFile(container, buildSyntheticCsv(1000, 250), 'narika-1000.csv');

    const reviewBtn = await screen.findByRole('button', { name: /review import/i });
    fireEvent.click(reviewBtn);

    const confirmBtn = await screen.findByRole('button', { name: /import 1000 gifts/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText('Import Successful')).toBeInTheDocument();
    });

    expect(mocks.invoke).toHaveBeenCalledTimes(5);
    const chunkLengths = mocks.invoke.mock.calls.map(
      (call) => (call[1] as { payloads: unknown[] }).payloads.length,
    );
    expect(chunkLengths).toEqual([200, 200, 200, 200, 200]);

    // 200 + 200 + 198 + 200 + 200 (fallback) = 998 gifts, 250 deduplicated donors.
    const rendered = document.body.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(rendered).toContain('998 gifts from 250 donors');
    expect(onTotalImported).toHaveBeenCalledTimes(1);
  });

  it('stops batching, refreshes committed rows, and surfaces the error if a middle chunk fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.invoke
      .mockResolvedValueOnce({ data: { metrics: { successful: 200 } }, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: new Error('Edge function timeout on batch 2'),
      });

    const { container } = render(
      <DonorImporter
        isOpen
        onClose={onClose}
        nonprofitId="np-narika"
        onTotalImported={onTotalImported}
      />,
    );

    selectCsvFile(container, buildSyntheticCsv(450, 80), 'narika-450.csv');

    fireEvent.click(await screen.findByRole('button', { name: /review import/i }));
    fireEvent.click(await screen.findByRole('button', { name: /import 450 gifts/i }));

    expect(await screen.findByText('Edge function timeout on batch 2')).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
    expect(onTotalImported).toHaveBeenCalledTimes(1);
  });

  it('auto-detects Keela, Paybee, and Employer Match CSVs, collapses duplicates, and deduplicates constituents across sources without fabricating emails', async () => {
    mocks.invoke.mockResolvedValueOnce({
      data: { metrics: { successful: 4 } },
      error: null,
    });

    const { container } = render(
      <DonorImporter
        isOpen
        onClose={onClose}
        nonprofitId="np-narika"
        onTotalImported={onTotalImported}
      />,
    );

    const keelaCsv = [
      'Transaction ID,Origin ID,Name - First Name,Name - Last Name,Primary Email,Primary Postal Code,Total Amount of Gift,Date of Gift,Impact Area',
      'K-1,C-10,Priya,Nair,priya@example.org,94538,$250.00,09/01/2026,Helpline',
      'K-1,C-10,Priya,Nair,priya@example.org,94538,$250.00,2026-09-01,Helpline',
      'K-2,C-20,Meena,Desai,,94539,$400.00,09/05/2026,Shelter',
    ].join('\n');
    selectCsvFile(container, keelaCsv, 'keela-donations.csv');

    expect(await screen.findByTestId('source-preset-badge-keela')).toHaveTextContent(
      'Preset: Keela Export',
    );
    expect(screen.getByTestId('multisource-dedup-summary')).toHaveTextContent(
      '1 duplicate collapsed',
    );

    const addInput = screen.getByTestId('add-csv-source-input');
    const paybeeCsv = [
      'Paybee Transaction ID,Paddle Number,Bidder Name,Bidder Email,Zip Code,Winning Bid,Event Date,Event Name',
      'PB-1,77,Meena Desai,,94539,$300.00,09/13/2026,Annual Gala 2026',
    ].join('\n');
    fireEvent.change(addInput, {
      target: { files: [new File([paybeeCsv], 'paybee-gala.csv', { type: 'text/csv' })] },
    });

    const matchCsv = [
      'Benevity Transaction ID,Employee Name,Employee Email,Employer Name,Match Status,Company Match Amount,Disbursement Date,Program Designation',
      'BEN-1,Priya Nair,PRIYA@example.org,Adobe Inc.,Disbursed,$250.00,2026-10-02,Helpline',
    ].join('\n');
    fireEvent.change(addInput, {
      target: { files: [new File([matchCsv], 'benevity-match.csv', { type: 'text/csv' })] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('source-preset-badge-matching_gift')).toBeInTheDocument();
    });
    const summary = screen.getByTestId('multisource-dedup-summary');
    expect(summary).toHaveTextContent('5 raw rows');
    expect(summary).toHaveTextContent('4 cleaned gifts');
    expect(summary).toHaveTextContent('2 constituents');
    expect(summary).toHaveTextContent('1 duplicate collapsed');
    expect(summary).toHaveTextContent('1 matching gift');

    fireEvent.click(screen.getByRole('button', { name: /review import/i }));
    fireEvent.click(await screen.findByRole('button', { name: /import 4 gifts/i }));

    await waitFor(() => {
      expect(screen.getByText('Import Successful')).toBeInTheDocument();
    });

    const sentPayloads = (
      mocks.invoke.mock.calls[0][1] as { payloads: Array<Record<string, unknown>> }
    ).payloads;
    expect(sentPayloads).toHaveLength(4);
    expect(
      sentPayloads
        .filter((p) => p.donor_name === 'Meena Desai')
        .every((p) => p.donor_email === null),
    ).toBe(true);
    expect(document.body.textContent?.replace(/\s+/g, ' ')).toContain('4 gifts from 2 donors');
  });
});
