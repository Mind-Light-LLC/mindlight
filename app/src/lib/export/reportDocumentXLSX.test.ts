import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import * as XLSX from 'xlsx';
import { exportFixture, tableNode } from './reportDocument/fixture.testData';
import { exportReportXLSX } from './reportDocumentXLSX';
import { letterheadFrom } from './reportStandards';

const originalBlob = globalThis.Blob;
beforeAll(() => {
  // jsdom's Blob has no arrayBuffer(); Node's does.
  globalThis.Blob = NodeBlob as unknown as typeof Blob;
});
afterAll(() => {
  globalThis.Blob = originalBlob;
});

async function readWorkbook(blob: Blob): Promise<XLSX.WorkBook> {
  // Node's Blob hands back a buffer from another realm; re-wrap it so SheetJS sees bytes.
  return XLSX.read(new Uint8Array(await blob.arrayBuffer()), { type: 'array' });
}

describe('exportReportXLSX', () => {
  it('writes a workbook the spreadsheet library reads back, one sheet per part', async () => {
    const revision = exportFixture();
    revision.doc.content = [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Spending' }] },
      tableNode(2),
    ];
    const download = await exportReportXLSX(revision);
    expect(download.filename).toBe('Example-nonprofit-Quarterly-grant-report-r1.xlsx');
    expect(download.blob.type).toContain('spreadsheetml');
    expect(download.revision.version).toBe(1);
    const workbook = await readWorkbook(download.blob);
    expect(workbook.SheetNames).toEqual(['Figures', 'Spending', 'Sources']);
    const spending = XLSX.utils.sheet_to_json<(string | number | null)[]>(
      workbook.Sheets.Spending,
      { header: 1 },
    );
    expect(spending[0]).toEqual(['Category', 'Amount']);
    expect(spending[2]).toEqual(['Program expense 2', 1.25]);
    const figures = XLSX.utils.sheet_to_json<(string | number | null)[]>(workbook.Sheets.Figures, {
      header: 1,
    });
    expect(figures[4].slice(0, 2)).toEqual(['Spending in period', 0]);
  });

  it('names the file by the brand like the documents, prints the letterhead, refuses a forged review', async () => {
    const revision = exportFixture();
    const letterhead = letterheadFrom({ name: 'Riverbend Community Kitchen' });
    const download = await exportReportXLSX(revision, letterhead);
    expect(download.filename).toBe('Example-nonprofit-Quarterly-grant-report-r1.xlsx');
    const workbook = await readWorkbook(download.blob);
    const figures = XLSX.utils.sheet_to_json<(string | number | null)[]>(workbook.Sheets.Figures, {
      header: 1,
    });
    expect(figures[0][0]).toBe('Riverbend Community Kitchen');
    const forged = exportFixture();
    forged.doc.attrs.reporting.review = {
      status: 'reviewed',
      reviewerId: 'staff-2',
      reviewedAt: forged.savedAt,
      reviewedRevision: 1,
      reviewedArtifactId: forged.artifactId,
      reviewedCheckpointId: 'other',
    };
    await expect(exportReportXLSX(forged)).rejects.toThrow(/review/i);
  });
});
