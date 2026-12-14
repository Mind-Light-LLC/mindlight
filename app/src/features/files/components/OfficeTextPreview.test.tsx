import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as XLSX from 'xlsx';
import type { LibraryItem } from '@api';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { FilePreviewModal } from './FilePreviewModal';

const baseItem: LibraryItem = {
  id: 'workspace_file-1',
  kind: 'workspace_file',
  title: 'Budget.xlsx',
  discipline: 'finances',
  folder: 'budgets',
  folderLabel: 'Budgets',
  createdAt: '2026-09-01T00:00:00Z',
  url: 'https://example.com/files/budget.xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  fileSizeBytes: 4096,
  previewable: true,
};

function buildXlsxBytes(
  sheets: Array<{ name: string; rows: Array<Array<string | number>> }>,
): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name);
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(input);
  const doneWriting = writer.write(copy).then(() => writer.close());
  const reader = cs.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await doneWriting;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function buildDocxZip(xml: string, deflate = true): Promise<Uint8Array> {
  const nameBytes = new TextEncoder().encode('word/document.xml');
  const rawXml = new TextEncoder().encode(xml);
  const payload = deflate ? await deflateRaw(rawXml) : rawXml;
  const method = deflate ? 8 : 0;

  const localLen = 30 + nameBytes.byteLength + payload.byteLength;
  const centralLen = 46 + nameBytes.byteLength;
  const total = localLen + centralLen + 22;
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  view.setUint32(0, 0x04034b50, true);
  view.setUint16(8, method, true);
  view.setUint32(18, payload.byteLength, true);
  view.setUint32(22, rawXml.byteLength, true);
  view.setUint16(26, nameBytes.byteLength, true);
  bytes.set(nameBytes, 30);
  bytes.set(payload, 30 + nameBytes.byteLength);

  const centralStart = localLen;
  view.setUint32(centralStart, 0x02014b50, true);
  view.setUint16(centralStart + 10, method, true);
  view.setUint32(centralStart + 20, payload.byteLength, true);
  view.setUint32(centralStart + 24, rawXml.byteLength, true);
  view.setUint16(centralStart + 28, nameBytes.byteLength, true);
  view.setUint32(centralStart + 42, 0, true);
  bytes.set(nameBytes, centralStart + 46);

  const eocdStart = centralStart + centralLen;
  view.setUint32(eocdStart, 0x06054b50, true);
  view.setUint16(eocdStart + 8, 1, true);
  view.setUint16(eocdStart + 10, 1, true);
  view.setUint32(eocdStart + 12, centralLen, true);
  view.setUint32(eocdStart + 16, centralStart, true);

  return bytes;
}

function mockFetchBytes(bytes: Uint8Array) {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    text: async () => new TextDecoder().decode(bytes),
  } as Response);
}

beforeEach(() => {
  resetOverlayRuntime();
});

afterEach(() => {
  vi.restoreAllMocks();
  resetOverlayRuntime();
});

describe('FilePreviewModal inline Office and text previews', () => {
  it('renders .xlsx sheet tabs and scrollable table while keeping header Download active', async () => {
    const bytes = buildXlsxBytes([
      {
        name: 'Summary',
        rows: [
          ['Category', 'Amount'],
          ['Youth Grants', 125000],
        ],
      },
      {
        name: 'Details',
        rows: [
          ['Vendor', 'Status'],
          ['Community Kitchen', 'Paid'],
        ],
      },
    ]);
    mockFetchBytes(bytes);
    const onDownload = vi.fn();

    render(<FilePreviewModal item={baseItem} onClose={vi.fn()} onDownload={onDownload} />);

    expect(await screen.findByTestId('office-spreadsheet-preview')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Summary' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Youth Grants')).toBeInTheDocument();
    expect(screen.getByText('125000')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Details' }));
    expect(screen.getByText('Community Kitchen')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(onDownload).toHaveBeenCalledWith(baseItem);
  });

  it('caps large spreadsheets at 200 rows and states the hidden row count', async () => {
    const rows: Array<Array<string | number>> = [['Row', 'Label']];
    for (let i = 1; i <= 205; i += 1) {
      rows.push([i, `Entry ${i}`]);
    }
    mockFetchBytes(buildXlsxBytes([{ name: 'Ledger', rows }]));

    render(<FilePreviewModal item={baseItem} onClose={vi.fn()} onDownload={vi.fn()} />);

    expect(await screen.findByTestId('office-spreadsheet-preview')).toBeInTheDocument();
    expect(screen.getByText('Entry 199')).toBeInTheDocument();
    expect(screen.queryByText('Entry 200')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Showing first 200 of 206 rows \(6 more in file\)/),
    ).toBeInTheDocument();
  });

  it('renders .csv files inline as a table', async () => {
    const csv = new TextEncoder().encode('Donor,Gift\nAvery Stone,$2,500\n');
    mockFetchBytes(csv);

    render(
      <FilePreviewModal
        item={{ ...baseItem, title: 'Donors.csv', mimeType: 'text/csv' }}
        onClose={vi.fn()}
        onDownload={vi.fn()}
      />,
    );

    expect(await screen.findByTestId('office-spreadsheet-preview')).toBeInTheDocument();
    expect(screen.getByText('Avery Stone')).toBeInTheDocument();
  });

  it('extracts and renders .docx XML paragraphs inline', async () => {
    const xml =
      '<w:document><w:body><w:p><w:r><w:t>Board Minutes</w:t></w:r></w:p><w:p><w:r><w:t>Approved FY26 award &amp; budget.</w:t></w:r></w:p></w:body></w:document>';
    const docxBytes = await buildDocxZip(xml, true);
    mockFetchBytes(docxBytes);

    render(
      <FilePreviewModal
        item={{
          ...baseItem,
          title: 'Board Minutes.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }}
        onClose={vi.fn()}
        onDownload={vi.fn()}
      />,
    );

    const preview = await screen.findByTestId('office-text-preview');
    expect(preview).toHaveTextContent('Board Minutes');
    expect(preview).toHaveTextContent('Approved FY26 award & budget.');
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
  });

  it('renders .md and .txt files inline and falls back cleanly when CORS or fetch fails', async () => {
    mockFetchBytes(new TextEncoder().encode('# Grant Notes\nNext deadline is Friday.'));
    const onDownload = vi.fn();
    const { unmount } = render(
      <FilePreviewModal
        item={{ ...baseItem, title: 'Notes.md', mimeType: 'text/markdown' }}
        onClose={vi.fn()}
        onDownload={onDownload}
      />,
    );

    expect(await screen.findByTestId('office-text-preview')).toHaveTextContent('Grant Notes');
    unmount();

    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const failedItem = { ...baseItem, title: 'Private.docx', mimeType: null };
    render(<FilePreviewModal item={failedItem} onClose={vi.fn()} onDownload={onDownload} />);

    await waitFor(() =>
      expect(screen.getByTestId('preview-download-fallback')).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Download file' }));
    expect(onDownload).toHaveBeenCalledWith(failedItem);
  });

  it('pages 450+ row spreadsheets via Show next 200 rows and Load all rows without blind spots', async () => {
    const rows: Array<Array<string | number>> = [['Row', 'Label']];
    for (let i = 1; i <= 450; i += 1) {
      rows.push([i, `Ledger Line ${i}`]);
    }
    mockFetchBytes(buildXlsxBytes([{ name: 'FullGL', rows }]));

    render(<FilePreviewModal item={baseItem} onClose={vi.fn()} onDownload={vi.fn()} />);

    expect(await screen.findByTestId('office-spreadsheet-preview')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'FullGL' })).toHaveTextContent('FullGL(451 rows)');
    expect(screen.getByText('Ledger Line 199')).toBeInTheDocument();
    expect(screen.queryByText('Ledger Line 200')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Showing first 200 of 451 rows \(251 more in file\)/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show next 200 rows' }));
    expect(screen.getByText('Ledger Line 399')).toBeInTheDocument();
    expect(screen.queryByText('Ledger Line 400')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Showing first 400 of 451 rows \(51 more in file\)/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Load all rows' }));
    expect(screen.getByText('Ledger Line 450')).toBeInTheDocument();
    expect(screen.getByText('Showing all 451 rows in FullGL.')).toBeInTheDocument();
  });

  it('preserves empty middle cells across multi-sheet tabs so columns never shift left', async () => {
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.aoa_to_sheet([['Account', 'Department', 'GL Code', 'Amount']]);
    ws1['A2'] = { t: 's', v: 'Occupancy Rent' };
    ws1['D2'] = { t: 's', v: '$4,800.00' };
    ws1['!ref'] = 'A1:D2';
    XLSX.utils.book_append_sheet(wb, ws1, 'Operating');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Grant', 'Balance'],
        ['Cal OES', '$95,000'],
      ]),
      'Restricted',
    );
    const out = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    mockFetchBytes(out);

    render(<FilePreviewModal item={baseItem} onClose={vi.fn()} onDownload={vi.fn()} />);

    const preview = await screen.findByTestId('office-spreadsheet-preview');
    const bodyRow = preview.querySelectorAll('tbody tr')[0];
    const cells = Array.from(bodyRow.querySelectorAll('td')).map((td) => td.textContent);
    expect(cells).toEqual(['Occupancy Rent', '', '', '$4,800.00']);

    fireEvent.click(screen.getByRole('tab', { name: 'Restricted' }));
    expect(screen.getByText('$95,000')).toBeInTheDocument();
  });
});
