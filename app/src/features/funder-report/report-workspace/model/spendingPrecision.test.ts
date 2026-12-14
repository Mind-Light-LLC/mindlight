import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateSavedReport, type SavedReportRevision } from '@features/artifacts';
import { exportReportPDF } from '@lib/export/reportDocumentPDF';
import { exportReportDOCX } from '@lib/export/reportDocumentDOCX';
import { buildReportContent } from '@lib/export/reportDocument/content';
import { wordFiles } from '@lib/export/reportDocument/binary.testData';
import { buildGrantReportSnapshot } from './buildGrantReportSnapshot';
import { artifactId, brand, dataset, loaded, observedAt, setup } from './snapshotFixture.testData';
import type { GrantReportSnapshotRequest } from './types';

function request(amounts = [10.25], commitments = [100.5]): GrantReportSnapshotRequest {
  const data = dataset();
  data.transactions = [
    ...amounts.map((amount, index) => ({
      ...data.transactions[0],
      id: `expense-${index}`,
      amount,
    })),
    ...data.transactions.slice(1),
  ];
  data.allocations = [
    ...commitments.map((allocated_amount, index) => ({
      ...data.allocations[0],
      id: index === 0 ? 'a1' : `commitment-${index}`,
      allocated_amount,
    })),
    ...data.allocations.slice(1),
  ];
  return { artifactId, brand: structuredClone(brand), loaded: loaded(data), setup: setup() };
}

function savedFixture(input: GrantReportSnapshotRequest): SavedReportRevision {
  const snapshot = buildGrantReportSnapshot(input);
  expect(snapshot.doc).not.toBeNull();
  const checked = validateSavedReport({
    artifactId,
    nonprofitId: 'org-1',
    checkpointId: 'precision-fixture',
    version: 1,
    savedAt: observedAt,
    actorId: 'actor-1',
    doc: snapshot.doc,
  });
  expect(checked.issues).toEqual([]);
  if (!checked.value)
    throw new Error('Fixture snapshot did not satisfy the saved revision contract.');
  return checked.value;
}

function metric(revision: SavedReportRevision, id = 'grant:period-spending') {
  const found = revision.doc.attrs.reporting.metrics.find((item) => item.id === id);
  if (!found) throw new Error(`Missing fixture metric: ${id}`);
  return found;
}

describe('saved report precision across source scope and exports', () => {
  beforeAll(() => {
    vi.stubGlobal('crypto', webcrypto);
    vi.stubGlobal('Blob', NodeBlob);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const name = String(input).split('/').pop()?.split('?')[0] ?? '';
        if (!/^LiberationSans-(Regular|Bold|Italic|BoldItalic)\.ttf$/.test(name))
          throw new Error('Precision fixtures may load packaged fonts only; network is disabled.');
        const bytes = readFileSync(
          resolve(process.cwd(), 'src/lib/export/reportAssets/fonts', name),
        );
        return new Response(new Uint8Array(bytes));
      }),
    );
  });
  afterAll(() => vi.unstubAllGlobals());

  it('preserves 1,000 distinct cent expenses in a complete saved metric and both-format content', () => {
    const input = request(Array<number>(1_000).fill(0.1));
    const original = structuredClone(input);
    const revision = savedFixture(input);
    expect(metric(revision)).toMatchObject({ value: 100, state: 'complete', currency: 'EUR' });
    expect(metric(revision).sourceIds).toContain('transaction:expense-999');
    expect(metric(revision).sourceIds).not.toContain('transaction:t2');
    expect(metric(revision).sourceIds).not.toContain('transaction:t3');
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain('€100.00');
    expect(input).toEqual(original);
  });

  it('preserves exact approved commitments without including proposed or other-grant amounts', () => {
    const revision = savedFixture(request([10.25], Array<number>(1_000).fill(0.1)));
    expect(metric(revision, 'grant:commitments')).toMatchObject({ value: 100, state: 'complete' });
    expect(metric(revision, 'grant:commitments').sourceIds).not.toContain('allocation:a2');
    expect(metric(revision, 'grant:commitments').sourceIds).not.toContain('allocation:a3');
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain('€100.00');
  });

  it.each([
    ['PDF', exportReportPDF],
    ['Word', exportReportDOCX],
  ] as const)(
    'exports the repeated-cent saved fixture as real %s bytes',
    async (format, exporter) => {
      const revision = savedFixture(request(Array<number>(1_000).fill(0.1)));
      const original = structuredClone(revision);
      const download = await exporter(revision);
      expect(download.revision.checkpointId).toBe('precision-fixture');
      const bytes = await download.blob.arrayBuffer();
      if (format === 'Word') {
        const xml = wordFiles(bytes).get('word/document.xml')?.toString('utf8');
        expect(xml).toContain('€100.00');
        expect(xml).toContain('transaction:expense-999');
      } else {
        expect(Buffer.from(bytes).subarray(0, 4).toString()).toBe('%PDF');
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const document = await pdfjs.getDocument({
          data: new Uint8Array(bytes),
          useSystemFonts: false,
        }).promise;
        try {
          const pages = await Promise.all(
            Array.from({ length: document.numPages }, async (_, index) => {
              const page = await document.getPage(index + 1);
              const content = await page.getTextContent();
              return content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
            }),
          );
          expect(pages.join(' ')).toContain('€100.00');
          expect(pages.join(' ')).toContain('transaction:expense-999');
        } finally {
          await document.destroy();
        }
      }
      expect(revision).toEqual(original);
    },
  );

  it.each([1.005, 99.9999999999986])(
    'keeps the real PDF/Word guard for corrupted value %s',
    async (value) => {
      const revision = savedFixture(request());
      metric(revision).value = value;
      await expect(exportReportPDF(revision)).rejects.toThrow(/precision/i);
      await expect(exportReportDOCX(revision)).rejects.toThrow(/precision/i);
    },
  );

  it.each([1.005, -1.005, 1e-8, 0.01000001, Number.MAX_SAFE_INTEGER])(
    'rejects original source amount %s before creating a snapshot',
    (amount) => {
      const commitmentAmount = amount === -1.005 ? -1 : amount;
      for (const input of [request([amount]), request([10.25], [commitmentAmount])]) {
        const result = buildGrantReportSnapshot(input);
        expect(result.doc).toBeNull();
        expect(result.issues.join(' ')).toMatch(/safely in cents/);
      }
    },
  );

  it('rejects unsafe total cents even when each source amount is valid', () => {
    const amounts = [50_000_000_000_000, 50_000_000_000_000];
    for (const input of [request(amounts), request([10.25], amounts)]) {
      const result = buildGrantReportSnapshot(input);
      expect(result.doc).toBeNull();
      expect(result.issues.join(' ')).toMatch(/totals exceed safe precision/);
    }
  });

  it('marks a cent-losing aggregate unavailable with blocking provenance', () => {
    const revision = savedFixture(request([70_368_744_177_664, 0.01]));
    expect(metric(revision)).toMatchObject({ value: null, state: 'missing' });
    expect(metric(revision).provenance.gaps).toEqual(
      expect.arrayContaining([expect.objectContaining({ severity: 'blocking' })]),
    );
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain(
      'Not available (missing)',
    );
  });
});
