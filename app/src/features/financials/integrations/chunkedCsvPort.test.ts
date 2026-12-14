import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CSV_BATCH_SIZE,
  parseCsvRecordCells,
  runChunkedCsvPort,
  scanCsvRecordSpans,
} from './chunkedCsvPort';
import {
  clearCsvPortProgress,
  getAllCsvPortProgress,
  getCsvPortProgress,
  subscribeCsvPortProgress,
  type CsvPortProgressEvent,
} from './csvPortProgressStore';

const commitMock = vi.hoisted(() => vi.fn());
vi.mock('@api', () => ({
  integrationsApi: {
    commitCanonicalIntake: commitMock,
  },
}));

describe('chunkedCsvPort (200,000-row streaming CSV batcher & progress store)', () => {
  beforeEach(() => {
    clearCsvPortProgress();
    commitMock.mockReset();
  });

  it('scans RFC 4180 CSV spans with BOM, CRLF, quoted commas, escaped quotes, and skips blank rows', () => {
    const csv =
      '\uFEFF"Case ID",Participant Name,Notes,Amount\r\n' +
      '101,"Vance, Elena","Quoted ""urgent"" intake, verified",1250\r\n' +
      '   \r\n' +
      ',,,\r\n' +
      '102,Marcus Chen,Standard intake,500\n';

    const idx = scanCsvRecordSpans(csv);
    expect(idx.rowCount).toBe(2);
    const clean = csv.slice(1);
    expect(parseCsvRecordCells(clean, idx.headerStart, idx.headerEnd)).toEqual([
      'Case ID',
      'Participant Name',
      'Notes',
      'Amount',
    ]);
    expect(parseCsvRecordCells(clean, idx.rowStarts[0], idx.rowEnds[0])).toEqual([
      '101',
      'Vance, Elena',
      'Quoted "urgent" intake, verified',
      '1250',
    ]);
  });

  it('streams 200,000 CSV rows in 100 slices of 2,000 rows without DOM growth and publishes live progress', async () => {
    const lines = ['RecordId,ClientName,Program,Hours'];
    for (let i = 1; i <= 200000; i++) {
      lines.push(`APR-${i},Participant ${i},Housing Stability,4`);
    }
    const hugeCsv = lines.join('\n');

    const observed: CsvPortProgressEvent[] = [];
    const unsub = subscribeCsvPortProgress((evt) => {
      if (evt) observed.push(evt);
    });

    const domNodesBefore = document.getElementsByTagName('*').length;
    let callIdx = 0;
    const customCommit = vi.fn(async (batch) => {
      callIdx += 1;
      return {
        data: {
          syncRunId: 'run_apricot_200k',
          counts: { records: batch.rows.length },
          rejected: callIdx === 50 ? [{ row: 1, reason: 'missing_date' }] : [],
        },
        error: null,
      };
    });

    const result = await runChunkedCsvPort({
      nonprofitId: 'np-1',
      provider: 'apricot',
      providerName: 'Apricot',
      csvText: hugeCsv,
      batchSize: DEFAULT_CSV_BATCH_SIZE,
      custody: 'adopted',
      commitBatch: customCommit,
    });
    unsub();

    expect(document.getElementsByTagName('*').length).toBe(domNodesBefore);
    expect(customCommit).toHaveBeenCalledTimes(100);
    expect(customCommit.mock.calls[0]?.[0]).toMatchObject({
      nonprofitId: 'np-1',
      provider: 'apricot',
      custody: 'adopted',
      sliceIndex: 1,
      totalSlices: 100,
    });
    expect(customCommit.mock.calls[0]?.[0]?.rows).toHaveLength(2000);
    expect(customCommit.mock.calls[99]?.[0]).toMatchObject({
      sliceIndex: 100,
      totalSlices: 100,
      syncRunId: 'run_apricot_200k',
    });

    expect(result).toEqual({
      provider: 'apricot',
      providerName: 'Apricot',
      totalRows: 200000,
      rowsProcessed: 200000,
      totalSlices: 100,
      quarantinedCount: 1,
      counts: { records: 200000 },
      syncRunId: 'run_apricot_200k',
    });

    expect(observed[0]).toMatchObject({
      provider: 'apricot',
      providerName: 'Apricot',
      status: 'running',
      rowsProcessed: 0,
      totalRows: 200000,
      sliceIndex: 1,
      totalSlices: 100,
    });
    const mid = observed[50];
    expect(mid).toMatchObject({
      status: 'running',
      rowsProcessed: 100000,
      totalRows: 200000,
      sliceIndex: 50,
      totalSlices: 100,
      quarantinedCount: 1,
    });
    const last = getCsvPortProgress('apricot');
    expect(last).toMatchObject({
      status: 'completed',
      rowsProcessed: 200000,
      totalRows: 200000,
      sliceIndex: 100,
      totalSlices: 100,
      quarantinedCount: 1,
    });
    expect(Object.keys(getAllCsvPortProgress())).toEqual(['apricot']);
  });

  it('supports File.text() and default integrationsApi.commitCanonicalIntake, and surfaces mid-batch errors', async () => {
    commitMock
      .mockResolvedValueOnce({
        data: { counts: { transactions: 2 }, quarantinedCount: 0 },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: 'Edge rate limit reached' });

    const fileLike = {
      text: async () => 'TxnId,Gross\nTX-1,50.00\nTX-2,75.00\nTX-3,90.00\nTX-4,15.00\n',
    };

    await expect(
      runChunkedCsvPort({
        nonprofitId: 'np-9',
        provider: 'paypal',
        providerName: 'PayPal',
        file: fileLike,
        batchSize: 2,
        custody: 'mirrored',
      }),
    ).rejects.toThrow('Edge rate limit reached');

    expect(commitMock).toHaveBeenCalledTimes(2);
    expect(getCsvPortProgress('paypal')).toMatchObject({
      provider: 'paypal',
      status: 'failed',
      rowsProcessed: 2,
      totalRows: 4,
      sliceIndex: 2,
      totalSlices: 2,
      errorMessage: 'Edge rate limit reached',
    });

    clearCsvPortProgress('paypal');
    expect(getCsvPortProgress('paypal')).toBeNull();
  });

  it('supports pre-parsed rows and rejects empty CSV files honestly', async () => {
    commitMock.mockResolvedValue({ data: { counts: { grants: 2 } }, error: null });
    const res = await runChunkedCsvPort({
      nonprofitId: 'np-1',
      provider: 'submittable',
      headers: ['Title', 'Amount'],
      rows: [
        { Title: 'Youth Arts', Amount: '10000' },
        { Title: 'Food Pantry', Amount: '25000' },
      ],
      batchSize: 10,
    });
    expect(res.rowsProcessed).toBe(2);
    await expect(
      runChunkedCsvPort({ nonprofitId: 'np-1', provider: 'submittable', csvText: '   \n  ' }),
    ).rejects.toThrow(/No rows found/);
  });

  it('marks progress and result as validated_preview_only when commitCanonicalIntake writes zero rows', async () => {
    commitMock.mockResolvedValue({
      data: {
        confirmed: true,
        persisted: false,
        persistedRowCount: 0,
        status: 'validated_preview_only',
        counts: { ledgerTransactions: 2 },
      },
      error: null,
    });

    const result = await runChunkedCsvPort({
      nonprofitId: 'np-1',
      provider: 'quickbooks',
      providerName: 'QuickBooks',
      csvText: 'Date,Account,Amount\n2026-09-01,Program Grants,1500\n2026-09-02,Rent,800\n',
    });

    expect(result).toMatchObject({
      provider: 'quickbooks',
      rowsProcessed: 2,
      persisted: false,
      persistedRowCount: 0,
      status: 'validated_preview_only',
    });
    expect(getCsvPortProgress('quickbooks')).toMatchObject({
      status: 'validated_preview_only',
      persisted: false,
      persistedRowCount: 0,
      rowsProcessed: 2,
      totalRows: 2,
    });
  });
});
