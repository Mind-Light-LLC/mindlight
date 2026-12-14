import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { Blob as NodeBlob } from 'node:buffer';
import { resolve } from 'node:path';
import { exportReportPDF } from './reportDocumentPDF';
import { exportReportDOCX } from './reportDocumentDOCX';
import { buildReportContent } from './reportDocument/content';
import { wordFiles } from './reportDocument/binary.testData';
import type { ReportParagraph } from './reportDocument/types';
import { exportFixture, paragraph, tableNode, textNode } from './reportDocument/fixture.testData';
import { letterheadFrom } from './reportStandards';

describe('saved report content for both native formats', () => {
  it('preserves Unicode prose, measured zero, empty cells and source references', () => {
    const revision = exportFixture();
    const original = structuredClone(revision);
    const report = buildReportContent(revision);
    const text = JSON.stringify(report.blocks);
    expect(text).toContain('Año de acción: café, Ω, Ж.');
    expect(text).toContain('$0.00');
    expect(text).toContain('transaction-1');
    const table = report.blocks.find((b) => b.type === 'table');
    expect(table?.rows[1].cells[1].paragraphs[0].runs).toEqual([]);
    expect(report.revision.version).toBe(1);
    expect(revision).toEqual(original);
  });

  it('distinguishes unavailable values from actual zero and retains negative cents', () => {
    const revision = exportFixture();
    revision.doc.attrs.reporting.metrics[0].value = 0.1 + 0.2;
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain('$0.30');
    revision.doc.attrs.reporting.metrics[0].value = 262144.03;
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain('$262,144.03');
    revision.doc.attrs.reporting.metrics[0].value = -12.34;
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain('-$12.34');
    revision.doc.attrs.reporting.metrics[0].state = 'missing';
    revision.doc.attrs.reporting.metrics[0].value = null;
    const report = buildReportContent(revision);
    expect(JSON.stringify(report.blocks)).toContain('Not available (missing)');
    expect(report.notices.join(' ')).toContain('missing');
  });

  it.each([1.005, 1e-8, 0.01000001, Number.MAX_SAFE_INTEGER])(
    'rejects unrepresentable currency precision %s',
    (value) => {
      const revision = exportFixture();
      revision.doc.attrs.reporting.metrics[0].value = value;
      expect(() => buildReportContent(revision)).toThrow(/precision/i);
    },
  );

  it('preserves the saved currency minor units', () => {
    const revision = exportFixture();
    const metric = revision.doc.attrs.reporting.metrics[0];
    metric.currency = 'KWD';
    metric.value = 1.234;
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain('1.234');
    metric.currency = 'JPY';
    expect(() => buildReportContent(revision)).toThrow(/precision/i);
  });

  it('carries metric caveats, remedies and unavailable target source bindings', () => {
    const revision = exportFixture();
    const metric = revision.doc.attrs.reporting.metrics[0];
    metric.provenance.gaps = [
      {
        severity: 'material',
        statement: 'Currency was declared by staff.',
        remedy: 'Confirm against the ledger.',
      },
    ];
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain(
      'Currency was declared by staff.',
    );
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain(
      'Confirm against the ledger.',
    );
    metric.value = null;
    metric.state = 'missing';
    metric.role = 'target';
    expect(JSON.stringify(buildReportContent(revision).blocks)).toContain(
      'Not available (missing) [target] [1]',
    );
  });

  it('keeps list sequence, inline styles, links and hard breaks', () => {
    const revision = exportFixture();
    revision.doc.content = [
      {
        type: 'orderedList',
        attrs: { start: 4 },
        content: [
          {
            type: 'listItem',
            content: [
              {
                type: 'paragraph',
                content: [
                  { ...textNode('First'), marks: [{ type: 'bold' }, { type: 'italic' }] },
                  { type: 'hardBreak' },
                  {
                    ...textNode('Read evidence'),
                    marks: [{ type: 'link', attrs: { href: 'https://mindlight.studio' } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ];
    const list = buildReportContent(revision).blocks.find(
      (b): b is ReportParagraph => b.type === 'paragraph' && Boolean(b.list),
    );
    expect(list?.list?.index).toBe(4);
    expect(list?.runs[0]).toMatchObject({ text: 'First', bold: true, italic: true });
    expect(list?.runs[1].text).toBe('\n');
    expect(list?.runs[2].link).toBe('https://mindlight.studio');
  });

  it.each([
    { type: 'image', attrs: { src: 'https://mindlight.studio/image.png' } },
    { type: 'paragraph', attrs: { mysteriousLayout: 'hidden' }, content: [textNode('Keep me')] },
    { type: 'paragraph', content: [{ ...textNode('Keep me'), marks: [{ type: 'highlight' }] }] },
    {
      type: 'paragraph',
      content: [
        {
          ...textNode('Keep me'),
          marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
        },
      ],
    },
  ])('rejects unsupported content at its document path', (node) => {
    const revision = exportFixture();
    revision.doc.content = [node];
    expect(() => buildReportContent(revision)).toThrow(/content\[0\]/);
  });

  it('rejects merged, ragged and nested tables', () => {
    const revision = exportFixture();
    const merged = tableNode(1);
    merged.content![1].content![0].attrs = { colspan: 2 };
    revision.doc.content = [merged];
    expect(() => buildReportContent(revision)).toThrow(/merged/i);
    revision.doc.content = [tableNode(1)];
    revision.doc.content[0].content![1].content!.pop();
    expect(() => buildReportContent(revision)).toThrow(/rectangular/i);
    revision.doc.content = [tableNode(1)];
    revision.doc.content[0].content![1].content![0].content = [tableNode(1)];
    expect(() => buildReportContent(revision)).toThrow(/nested/i);
    revision.doc.content = [tableNode(1)];
    revision.doc.content[0].content![1].content![0].type = 'tableHeader';
    expect(() => buildReportContent(revision)).toThrow(/mixed header/i);
  });

  it('binds the exact revision and refuses a forged review', () => {
    const revision = exportFixture();
    revision.doc.attrs.reporting.review = {
      status: 'reviewed',
      reviewerId: 'staff-2',
      reviewedAt: revision.savedAt,
      reviewedRevision: 1,
      reviewedArtifactId: revision.artifactId,
      reviewedCheckpointId: 'other',
    };
    expect(() => buildReportContent(revision)).toThrow(/review/i);
  });

  it('adds draft, template, scope, revision and external edit notices to the common content', () => {
    const revision = exportFixture();
    revision.doc.content = [paragraph('A report is editable.')];
    const content = JSON.stringify(buildReportContent(revision));
    for (const expected of [
      'Draft report',
      '2026-04-01',
      '2026-06-30',
      'Example funder',
      'grant-progress',
      'checkpoint-1',
      'External edits',
    ]) {
      expect(content).toContain(expected);
    }
  });
});

describe('letterhead from Report standards', () => {
  const org = {
    name: 'Riverbend Community Kitchen',
    ein: '00-0000000',
    mailing_address: '412 River Road, Suite 2',
    city: 'Riverbend',
    state: 'CO',
    postal_code: '80401',
    phone: '(303) 555-0142',
    website_url: 'https://riverbend.example',
    report_standards: { pageSize: 'a4', footer: { unaudited: true, draftWatermark: true } },
  };

  it('prints the address, EIN and footer sentences, and takes the page size and draft mark', () => {
    const revision = exportFixture();
    revision.doc.content = [paragraph('A report is editable.')];
    const content = buildReportContent(revision, letterheadFrom(org));
    const text = JSON.stringify(content.blocks);
    expect(text).toContain('412 River Road, Suite 2, Riverbend, CO 80401');
    expect(text).toContain('EIN 00-0000000');
    expect(text).toContain('(303) 555-0142');
    expect(text).toContain('https://riverbend.example');
    expect(text).toContain('Unaudited management report.');
    expect(text).toContain('Section 501(c)(3)');
    expect(content.page).toBe('a4');
    expect(content.draftMark).toBe(true);
    expect(content.pageNumbers).toBe(true);
  });

  it('never prints the tax-exempt line without an EIN and drops the draft mark once reviewed', () => {
    const revision = exportFixture();
    revision.doc.content = [paragraph('A report is editable.')];
    revision.doc.attrs.reporting.review = {
      status: 'reviewed',
      reviewerId: 'staff-reviewer',
      reviewedRevision: revision.version,
      reviewedAt: revision.savedAt,
      reviewedArtifactId: revision.artifactId,
      reviewedCheckpointId: revision.checkpointId,
    };
    const content = buildReportContent(revision, letterheadFrom({ ...org, ein: null }));
    expect(JSON.stringify(content.blocks)).not.toContain('501(c)(3)');
    expect(content.draftMark).toBe(false);
  });

  it('prints as it always did when no letterhead is supplied', () => {
    const revision = exportFixture();
    revision.doc.content = [paragraph('A report is editable.')];
    const content = buildReportContent(revision);
    expect(content.page).toBe('letter');
    expect(content.draftMark).toBe(false);
    expect(JSON.stringify(content.blocks)).not.toContain('Unaudited management report.');
  });
});

describe('actual saved report downloads', () => {
  beforeAll(() => {
    vi.stubGlobal('crypto', webcrypto);
    vi.stubGlobal('Blob', NodeBlob);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const name = String(input).split('/').pop()?.split('?')[0] ?? '';
        if (!/^LiberationSans-(Regular|Bold|Italic|BoldItalic)\.ttf$/.test(name)) {
          throw new Error('Export tried to fetch a resource other than its packaged fonts.');
        }
        const bytes = readFileSync(
          resolve(process.cwd(), 'src/lib/export/reportAssets/fonts', name),
        );
        return new Response(new Uint8Array(bytes));
      }),
    );
  });
  afterAll(() => vi.unstubAllGlobals());

  it('creates searchable paginated PDF and native Word from the same captured revision', async () => {
    const revision = exportFixture();
    revision.doc.content.push({
      type: 'orderedList',
      attrs: { start: 4 },
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { ...textNode('Editable action'), marks: [{ type: 'bold' }, { type: 'italic' }] },
                { type: 'hardBreak' },
                {
                  ...textNode('Evidence link'),
                  marks: [{ type: 'link', attrs: { href: 'https://mindlight.studio' } }],
                },
              ],
            },
          ],
        },
      ],
    });
    revision.doc.content.push(tableNode(65));
    const [pdf, word] = await Promise.all([exportReportPDF(revision), exportReportDOCX(revision)]);
    expect(pdf.revision).toEqual(word.revision);
    expect(pdf.filename).toMatch(/-r1\.pdf$/);
    expect(word.filename).toMatch(/-r1\.docx$/);
    const pdfBytes = new Uint8Array(await pdf.blob.arrayBuffer());
    expect(Buffer.from(pdfBytes.subarray(0, 4)).toString()).toBe('%PDF');
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const document = await pdfjs.getDocument({ data: pdfBytes, useSystemFonts: false }).promise;
    expect(document.numPages).toBeGreaterThan(1);
    const pages = await Promise.all(
      Array.from({ length: document.numPages }, async (_, index) => {
        const page = await document.getPage(index + 1);
        const content = await page.getTextContent();
        return content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
      }),
    );
    const text = pages.join(' ');
    for (const value of [
      'Año de acción',
      'café',
      'Ω',
      'Ж',
      '$0.00',
      'Program expense 65',
      'transaction-1',
    ]) {
      expect(text).toContain(value);
    }
    expect(pages.filter((page) => page.includes('Category')).length).toBeGreaterThan(1);
    const files = wordFiles(await word.blob.arrayBuffer());
    const xml = files.get('word/document.xml')?.toString('utf8') ?? '';
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('Program expense 65');
    expect(xml).toContain('Año de acción');
    expect(xml).toContain('$0.00');
    expect(xml).toContain('<w:numPr>');
    expect(
      [...xml.matchAll(/<w:numId w:val="([^"]+)"/g)].every((match) => /^\d+$/.test(match[1])),
    ).toBe(true);
    expect(xml).toContain('<w:b/>');
    expect(xml).toContain('<w:i/>');
    expect(xml).toContain('<w:br/>');
    expect(xml).toContain('<w:hyperlink');
    expect(xml.match(/<w:type w:val="nextPage"\/>/g)?.length).toBeGreaterThan(0);
    expect(xml.match(/<w:tblHeader\/>/g)).toHaveLength(5);
    expect(files.get('word/numbering.xml')?.toString('utf8')).toContain('<w:start w:val="4"/>');
    const fontTable = files.get('word/fontTable.xml')?.toString('utf8') ?? '';
    for (const face of ['embedRegular', 'embedBold', 'embedItalic', 'embedBoldItalic'])
      expect(fontTable).toContain(face);
    expect([...files.keys()].filter((name) => name.endsWith('.odttf'))).toHaveLength(4);
    expect([...files.keys()].some((name) => name.startsWith('word/media/'))).toBe(false);
    await document.destroy();
  });

  it('blocks unknown glyphs and unresolved branding in both formats while retaining the draft', async () => {
    const revision = exportFixture();
    revision.doc.content = [paragraph('Unsupported 😀')];
    const original = structuredClone(revision);
    await expect(exportReportPDF(revision)).rejects.toThrow(/unsupported/i);
    await expect(exportReportDOCX(revision)).rejects.toThrow(/unsupported/i);
    expect(revision).toEqual(original);
    revision.doc.content = [paragraph('Ready to review.')];
    revision.doc.attrs.reporting.brand.logo.state = 'unresolved';
    await expect(exportReportPDF(revision)).rejects.toThrow(/logo/i);
    await expect(exportReportDOCX(revision)).rejects.toThrow(/logo/i);
  });
});
