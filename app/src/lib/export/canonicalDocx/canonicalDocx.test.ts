// @vitest-environment node
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildFunderReport } from '@lib/export/funderReport/model';
import { letterheadFrom } from '@lib/export/reportStandards';
import {
  buildFunderReportCanonicalDocument,
  buildGrantApplicationCanonicalDocument,
  CANONICAL_DOCX_MIME,
  renderCanonicalDocumentDocx,
  type CanonicalDocxDocument,
} from './index';

async function unzipDocxXmlEntries(blob: Blob): Promise<Map<string, string>> {
  const arrayBuffer =
    typeof blob.arrayBuffer === 'function'
      ? await blob.arrayBuffer()
      : await new Response(blob).arrayBuffer();
  const buf = Buffer.from(arrayBuffer);

  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) {
    eocd -= 1;
  }
  expect(eocd).toBeGreaterThanOrEqual(0);

  const entryCount = buf.readUInt16LE(eocd + 10);
  let cdOffset = buf.readUInt32LE(eocd + 16);
  const files = new Map<string, string>();

  for (let i = 0; i < entryCount; i += 1) {
    expect(buf.readUInt32LE(cdOffset)).toBe(0x02014b50);
    const compressionMethod = buf.readUInt16LE(cdOffset + 10);
    const compressedSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);

    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compressedSize);
    const rawBytes = compressionMethod === 8 ? inflateRawSync(rawSlice) : rawSlice;

    if (name.endsWith('.xml') || name.endsWith('.rels')) {
      files.set(name, rawBytes.toString('utf8'));
    }
    cdOffset += 46 + nameLen + extraLen + commentLen;
  }

  return files;
}

function makeSampleFinancialDocument(
  overrides: Partial<CanonicalDocxDocument> = {},
): CanonicalDocxDocument {
  return {
    schemaVersion: 1,
    archetype: 'financial_schedule',
    issuer: {
      displayName: 'Riverbend Kitchen',
      legalName: 'Riverbend Community Kitchen, Inc.',
      ein: '94-1234567',
      addressLine: '412 River Rd, Oakland, CA 94607',
      phone: '(510) 555-0142',
      website: 'https://riverbendkitchen.org',
      accentHex: '#1e3a5f',
    },
    recipient: {
      organizationName: 'Sierra Community Foundation',
      contactName: 'Elena Vance',
      contactTitle: 'Senior Program Officer',
      addressLine: '100 Market St, San Francisco, CA 94105',
    },
    meta: {
      title: 'FY2026 Program Financial Schedule',
      subtitle: 'Rural Water & Nutrition Access Initiative',
      preparedDate: '2026-12-09',
      periodLabel: '2026-01-01 to 2026-12-31',
      zeroFingerprint: true,
      includeVerificationSeal: false,
      draftWatermark: false,
    },
    blocks: [
      {
        kind: 'cover',
        eyebrow: 'Annual Financial Filing',
        title: 'FY2026 Program Financial Schedule',
        subtitle: 'Rural Water & Nutrition Access Initiative',
        preparedFor: 'Sierra Community Foundation',
        preparedDate: '2026-12-09',
      },
      {
        kind: 'letter_salutation',
        dateLine: 'December 9, 2026',
        recipientLines: ['Elena Vance, Senior Program Officer', 'Sierra Community Foundation'],
        subjectLine: 'Grant #SCF-2026-104 Financial Schedule',
        salutation: 'Dear Ms. Vance:',
      },
      {
        kind: 'paragraph',
        align: 'left',
        indentLevel: 0,
        runs: [
          { text: 'Enclosed is our audited expenditure schedule for ' },
          { text: 'Grant #SCF-2026-104', bold: true, footnoteRef: '1' },
          { text: '.' },
        ],
      },
      {
        kind: 'key_value_grid',
        columns: 2,
        items: [
          { label: 'Grant Number', value: 'SCF-2026-104' },
          { label: 'Period', value: 'Jan 1, 2026 to Dec 31, 2026' },
        ],
      },
      {
        kind: 'section_heading',
        id: 'schedule-a',
        level: 1,
        numberLabel: '1',
        title: 'Schedule of Grant Expenditures',
        keepWithNext: true,
      },
      {
        kind: 'accounting_table',
        caption: 'Table 1: Program Budget vs. Actual Spend',
        columnWidthRatios: [0.55, 0.225, 0.225],
        repeatHeaderOnPageBreak: true,
        columns: [
          {
            key: 'line_item',
            label: 'Expense Category',
            align: 'left',
            format: 'text',
            cpaFirstAndTotalCurrencySymbol: false,
          },
          {
            key: 'budget',
            label: 'Approved Budget',
            align: 'right',
            format: 'currency_cents',
            cpaFirstAndTotalCurrencySymbol: true,
          },
          {
            key: 'actual',
            label: 'Actual Spend',
            align: 'right',
            format: 'currency_cents',
            cpaFirstAndTotalCurrencySymbol: true,
          },
        ],
        rows: [
          { kind: 'section_group', cells: ['Direct Program Costs', null, null] },
          { kind: 'data', cells: ['Personnel & Kitchen Staff', 15000000, 14250000] },
          { kind: 'data', cells: ['Fresh Produce & Cold Storage', 7500000, 7120000] },
          {
            kind: 'data',
            cells: ['Rural Mobile Distribution', 2500000, null],
            note: 'Q4 fuel invoices pending county reconciliation.',
          },
          {
            kind: 'subtotal',
            cells: ['Subtotal Direct Costs', 25000000, 21370000],
            ruleAbove: 'single',
            ruleBelow: 'none',
          },
          { kind: 'data', cells: ['Equipment Disposal Offset', 0, 0] },
          {
            kind: 'total',
            cells: ['Total Grant Expenditures', 25000000, 21370000],
            ruleAbove: 'single',
            ruleBelow: 'double',
          },
        ],
      },
      {
        kind: 'signature_certification',
        heading: 'Executive Certification',
        certificationText:
          'I certify that these figures accurately reflect our organization ledger.',
        signers: [{ name: 'Maya Lin', title: 'Executive Director', dateLabel: 'Date' }],
      },
      {
        kind: 'footnote_list',
        heading: 'Schedule Notes',
        items: [{ id: '1', label: '1', text: 'Restricted fund ledger account 4100-SCF.' }],
      },
    ],
    attachments: [],
    workspaceDiagnostics: {
      blockedLabels: ['Rural Mobile Distribution'],
      unrecordedFields: ['Rural Mobile Distribution'],
      warnings: ['Internal software diagnostic that must never appear in zeroFingerprint DOCX.'],
    },
    ...overrides,
  };
}

describe('renderCanonicalDocumentDocx', () => {
  it('emits zero "Mind Light" fingerprint across docProps/core.xml and all word/*.xml parts when zeroFingerprint is true', async () => {
    const doc = makeSampleFinancialDocument();
    const blob = await renderCanonicalDocumentDocx(doc);
    expect(blob.type).toBe(CANONICAL_DOCX_MIME);

    const xmlFiles = await unzipDocxXmlEntries(blob);
    const coreXml = xmlFiles.get('docProps/core.xml') ?? '';
    expect(coreXml).toContain('<dc:creator>Riverbend Community Kitchen, Inc.</dc:creator>');
    expect(coreXml).toContain('<dc:title>FY2026 Program Financial Schedule</dc:title>');

    for (const [entryName, xml] of xmlFiles.entries()) {
      expect(xml, `Unexpected fingerprint in ${entryName}`).not.toMatch(/mind\s*light/i);
    }

    const documentXml = xmlFiles.get('word/document.xml') ?? '';
    expect(documentXml).not.toContain('Internal software diagnostic');
    expect(documentXml).not.toContain('This report has figures it cannot support');
  });

  it('converts marginsPt to exact OOXML twips, baseSizePt to half-points, and applies custom org font families and keepNext', async () => {
    const doc = makeSampleFinancialDocument();
    const blob = await renderCanonicalDocumentDocx(doc, {
      pageSize: 'letter',
      marginsPt: { top: 72, right: 54, bottom: 72, left: 54 },
      typography: {
        headingFamily: 'Garamond',
        bodyFamily: 'Georgia',
        monoFamily: 'Courier New',
        baseSizePt: 11,
        lineHeight: 1.15,
        paragraphSpacingPt: 6,
        headingScale: [1.6, 1.3, 1.1],
      },
    });

    const xmlFiles = await unzipDocxXmlEntries(blob);
    const documentXml = xmlFiles.get('word/document.xml') ?? '';
    const stylesXml = xmlFiles.get('word/styles.xml') ?? '';

    expect(documentXml).toMatch(
      /<w:pgMar[^>]*w:top="1440"[^>]*w:right="1080"[^>]*w:bottom="1440"[^>]*w:left="1080"/,
    );
    expect(documentXml).toMatch(/<w:pgSz[^>]*w:w="12240"[^>]*w:h="15840"/);
    expect(stylesXml).toContain('w:ascii="Georgia"');
    expect(stylesXml).toContain('w:val="22"');
    expect(documentXml).toContain('w:ascii="Garamond"');
    expect(documentXml).toContain('<w:keepNext/>');
  });

  it('renders CPA accounting tables with unequal w:gridCol widths, w:tblHeader, CPA $ rules, double-ruled totals, and "Not recorded" nulls', async () => {
    const doc = makeSampleFinancialDocument();
    const blob = await renderCanonicalDocumentDocx(doc);
    const xmlFiles = await unzipDocxXmlEntries(blob);
    const documentXml = xmlFiles.get('word/document.xml') ?? '';

    // Content width for Letter with 72pt (1440 twip) left/right margins is 12240 - 2880 = 9360 twips.
    // Ratios [0.55, 0.225, 0.225] => [5148, 2106, 2106] (unequal column widths!).
    expect(documentXml).toContain('<w:gridCol w:w="5148"/>');
    expect(documentXml).toContain('<w:gridCol w:w="2106"/>');
    expect(documentXml).toContain('<w:tblHeader/>');
    expect(documentXml).toContain('<w:jc w:val="right"/>');

    // First numeric data row gets '$': $150,000 and $142,500
    expect(documentXml).toContain('>$150,000</w:t>');
    expect(documentXml).toContain('>$142,500</w:t>');
    // Second numeric data row omits '$' per CPA rule: 75,000 and 71,200
    expect(documentXml).toContain('>75,000</w:t>');
    expect(documentXml).toContain('>71,200</w:t>');
    expect(documentXml).not.toContain('>$75,000</w:t>');
    // Subtotal row has single top rule and omits '$' because ruleBelow is 'none'
    expect(documentXml).toContain('>213,700</w:t>');
    // Null cell renders "Not recorded", never "$0", while genuine 0 renders "0"
    expect(documentXml).toContain('>Not recorded</w:t>');
    expect(documentXml).toContain('>0</w:t>');
    expect(documentXml).not.toContain('>$0</w:t>');
    // Double-ruled total row carries '$' AND w:val="double" bottom border
    expect(documentXml).toContain('>$250,000</w:t>');
    expect(documentXml).toContain('>$213,700</w:t>');
    expect(documentXml).toMatch(/<w:bottom[^>]*w:val="double"/);
  });

  it('configures titlePage first-page letterhead vs running header and omit_first_page footer numbering', async () => {
    const doc = makeSampleFinancialDocument();
    const blob = await renderCanonicalDocumentDocx(doc, {
      letterheadLayout: {
        logoAlignment: 'left',
        logoMaxWidthPt: 120,
        logoMaxHeightPt: 48,
        showFirstPageRule: true,
        runningHeaderOnSubsequentPages: true,
        pageNumberStyle: 'omit_first_page',
      },
    });

    const xmlFiles = await unzipDocxXmlEntries(blob);
    const documentXml = xmlFiles.get('word/document.xml') ?? '';
    expect(documentXml).toContain('<w:titlePg/>');

    const headers = [...xmlFiles.entries()]
      .filter(([name]) => /^word\/header\d+\.xml$/.test(name))
      .map(([, xml]) => xml);
    expect(headers.length).toBe(2);
    expect(headers.some((xml) => xml.includes('EIN 94-1234567'))).toBe(true);
    expect(
      headers.some((xml) =>
        xml.includes('Riverbend Kitchen  |  FY2026 Program Financial Schedule'),
      ),
    ).toBe(true);

    const footers = [...xmlFiles.entries()]
      .filter(([name]) => /^word\/footer\d+\.xml$/.test(name))
      .map(([, xml]) => xml);
    expect(footers.length).toBe(2);
    // One footer (first page) omits PAGE field; the default footer carries PAGE and NUMPAGES
    expect(footers.filter((xml) => xml.includes('PAGE')).length).toBe(1);
    expect(footers.some((xml) => xml.includes('NUMPAGES'))).toBe(true);
  });

  it('builds funder report and grant application CanonicalDocuments into clean zero-fingerprint Word twins', async () => {
    const letterhead = letterheadFrom({
      name: 'Harbor Aid',
      ein: '94-7654321',
      report_standards: { legalName: 'Harbor Community Aid, Inc.' },
    });
    const model = buildFunderReport({
      organizationName: 'Harbor Aid',
      funderName: 'Sierra Foundation',
      grantTitle: 'Youth Pantry Grant',
      amountAwarded: 50000,
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      programs: [{ id: 'p1', name: 'Youth Pantry' }],
      allocations: [
        {
          id: 'a1',
          nonprofit_id: 'org-1',
          grant_id: 'g1',
          program_id: 'p1',
          allocated_amount: 20000,
          status: 'approved',
          time_window_start: '2026-01-01',
          time_window_end: '2026-12-31',
        },
      ],
      outcomes: [],
      spend: [],
      spendReadStatus: 'partial',
      allocationReadStatus: 'complete',
      spendBasis: 'project-to-date',
      asOf: '2026-12-09T00:00:00Z',
    });

    const reportAst = buildFunderReportCanonicalDocument(model, letterhead);
    expect(reportAst.workspaceDiagnostics.blockedLabels).toContain('Spent in reporting period');
    const reportBlob = await renderCanonicalDocumentDocx(reportAst);
    const reportXml = await unzipDocxXmlEntries(reportBlob);
    expect(reportXml.get('docProps/core.xml')).toContain('Harbor Community Aid, Inc.');
    expect(reportXml.get('word/document.xml')).toContain('>Not recorded</w:t>');
    for (const xml of reportXml.values()) {
      expect(xml).not.toMatch(/mind\s*light/i);
    }

    const grantBuilt = buildGrantApplicationCanonicalDocument({
      title: 'Ford Foundation Community Resilience',
      organizationName: 'Harbor Aid',
      questionAnswers: { need: { content: 'Serving 1,400 families weekly.' } },
      documentChecklist: [
        { document_name: 'IRS 501(c)(3) Letter', required: true, status: 'pending' },
      ],
    });
    expect(grantBuilt.blockedLabels).toContain('Attachment: IRS 501(c)(3) Letter');
    const grantBlob = await renderCanonicalDocumentDocx(grantBuilt.document);
    const grantXml = await unzipDocxXmlEntries(grantBlob);
    expect(grantXml.get('word/document.xml')).toContain('Serving 1,400 families weekly.');
    for (const xml of grantXml.values()) {
      expect(xml).not.toMatch(/mind\s*light/i);
    }
  });
});
