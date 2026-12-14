import { escapeHtml } from '@lib/escapeHtml';
import {
  buildAccountingTableFromGrid,
  compileGrantApplicationToAst,
  formatAccountingTableRows,
  type CanonicalDocument,
} from '@lib/documentAst';
import { DOCUMENT_PAPER, isHexColor } from '@lib/export/reportStandards';
import type { ContentState, GrantMetaState, GrantTemplateDef, NonprofitRef } from './types';
import type { ColumnSchema, RowData } from '../../components/BrandedGrid/brandedGridTypes';

/** A section's persisted grid, keyed into the export by section id. */
export interface PdfDataTable {
  columns: ColumnSchema[];
  rows: RowData[];
}

/** Map of section id -> its data table, for funder-format table rendering. */
export type PdfDataTablesMap = Record<string, PdfDataTable>;

export interface PdfAttachmentItem {
  name: string;
  status: string;
  required: boolean;
}

export interface BuildPdfArgs {
  meta: GrantMetaState;
  nonprofit: NonprofitRef & { theme_color?: string | null };
  selectedTemplate: GrantTemplateDef;
  content: ContentState;
  date: string;
  /** Optional per-section grids. Sections present here render as HTML tables. */
  dataTables?: PdfDataTablesMap;
  /** Optional required-documents checklist for the appendix page. */
  attachments?: PdfAttachmentItem[];
  /** Optional formatted amount label (e.g. "$45,000"). */
  amountLabel?: string | null;
  /** Optional explicit organization accent hex; defaults to clean ink (#14110b), never Mind Light gold. */
  accentHex?: string | null;
  /** Clean external correspondence mode (defaults to true). */
  zeroFingerprint?: boolean;
}

function resolveProposalAccentHex(explicitAccent?: string | null): string {
  if (!isHexColor(explicitAccent)) return DOCUMENT_PAPER.ink;
  const trimmed = explicitAccent.trim();
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

/** Compile a GrantWriterModal / v2 workspace proposal directly to CanonicalDocument v1. */
export function compileGrantProposalAst(args: BuildPdfArgs): CanonicalDocument {
  const explicitAccent = args.accentHex ?? args.nonprofit.theme_color ?? null;
  return compileGrantApplicationToAst({
    meta: args.meta,
    nonprofit: {
      id: args.nonprofit.id,
      name: args.nonprofit.name,
      accentHex: isHexColor(explicitAccent) ? resolveProposalAccentHex(explicitAccent) : null,
    },
    selectedTemplate: {
      id: args.selectedTemplate.id,
      name: args.selectedTemplate.name,
      sections: args.selectedTemplate.sections.map((s) => ({ id: s.id, label: s.label })),
    },
    content: args.content,
    date: args.date,
    dataTables: args.dataTables,
    attachments: args.attachments,
    amountLabel: args.amountLabel,
    accentHex: isHexColor(explicitAccent) ? resolveProposalAccentHex(explicitAccent) : null,
    zeroFingerprint: args.zeroFingerprint ?? true,
  });
}

/**
 * Render one data-table section as an accounting-grade HTML table (explicit
 * unequal column widths, clean ink-on-paper rules, CPA first-and-total currency
 * symbols, and double-ruled totals footer). All cell values are HTML-escaped.
 */
export function renderDataTableSectionHtml(label: string, table: PdfDataTable): string {
  const astTable = buildAccountingTableFromGrid(table, label);
  if (!astTable) {
    return `
      <div class="section">
        <h2>${escapeHtml(label)}</h2>
        <div class="section-content">(No table data)</div>
      </div>
    `;
  }

  const colgroup = astTable.columnWidthRatios
    .map((ratio) => `<col style="width:${(ratio * 100).toFixed(2)}%;">`)
    .join('');

  const headCells = astTable.columns
    .map(
      (col) =>
        `<th style="text-align:${col.align};background:${DOCUMENT_PAPER.ground};color:${DOCUMENT_PAPER.ink};border-top:1px solid ${DOCUMENT_PAPER.ink};border-bottom:1.5px solid ${DOCUMENT_PAPER.ink};padding:8px 10px;font-size:12px;font-weight:700;">${escapeHtml(col.label)}</th>`,
    )
    .join('');

  const formattedRows = formatAccountingTableRows(astTable);
  const bodyRowParts: string[] = [];
  let footHtml = '';

  astTable.rows.forEach((row, rowIndex) => {
    const cells = formattedRows[rowIndex] ?? [];
    if (row.kind === 'total') {
      const footCells = astTable.columns
        .map(
          (col, colIndex) =>
            `<td style="text-align:${col.align};background:${DOCUMENT_PAPER.ground};color:${DOCUMENT_PAPER.ink};border-top:1px solid ${DOCUMENT_PAPER.ink};border-bottom:3px double ${DOCUMENT_PAPER.ink};padding:8px 10px;font-size:13px;font-weight:700;">${escapeHtml(cells[colIndex] ?? '')}</td>`,
        )
        .join('');
      footHtml = `<tfoot><tr>${footCells}</tr></tfoot>`;
      return;
    }

    const rowCells = astTable.columns
      .map(
        (col, colIndex) =>
          `<td style="text-align:${col.align};border-bottom:1px solid ${DOCUMENT_PAPER.rule};padding:7px 10px;font-size:13px;color:${DOCUMENT_PAPER.ink};">${escapeHtml(cells[colIndex] ?? '')}</td>`,
      )
      .join('');
    bodyRowParts.push(`<tr>${rowCells}</tr>`);
  });

  return `
    <div class="section">
      <h2>${escapeHtml(label)}</h2>
      <table style="width:100%;table-layout:fixed;border-collapse:collapse;margin-top:8px;font-family:'Open Sans',sans-serif;">
        <colgroup>${colgroup}</colgroup>
        <thead><tr>${headCells}</tr></thead>
        <tbody>${bodyRowParts.join('')}</tbody>
        ${footHtml}
      </table>
    </div>
  `;
}

export function buildGrantProposalPdfHtml(args: BuildPdfArgs): string {
  const {
    meta,
    nonprofit,
    selectedTemplate,
    content,
    date,
    dataTables,
    attachments = [],
    amountLabel = null,
  } = args;

  const ast = compileGrantProposalAst(args);
  const accentHex = resolveProposalAccentHex(ast.issuer.accentHex);
  const ink = DOCUMENT_PAPER.ink;
  const rule = DOCUMENT_PAPER.rule;
  const caption = DOCUMENT_PAPER.caption;
  const ground = DOCUMENT_PAPER.ground;

  const tocItems = selectedTemplate.sections
    .map(
      (sec, idx) =>
        `<li style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dotted ${rule};font-size:13px;"><span>${idx + 1}. ${escapeHtml(sec.label)}</span><span style="color:${caption};">Section ${idx + 1}</span></li>`,
    )
    .join('');

  const sectionsHtml = selectedTemplate.sections
    .map((sec, idx) => {
      const grid = dataTables?.[sec.id];
      if (grid) {
        return renderDataTableSectionHtml(`${idx + 1}. ${sec.label}`, grid);
      }
      const bodyText = (content[sec.id] ?? '').trim();
      return `
        <div class="section">
          <h2>${idx + 1}. ${escapeHtml(sec.label)}</h2>
          <div class="section-content">${escapeHtml(bodyText || 'Not recorded')}</div>
        </div>
      `;
    })
    .join('');

  const attachmentsHtml =
    ast.attachments.length > 0
      ? `<div class="section">
          <h2>Appendix: Required Supporting Documents</h2>
          <table style="width:100%;table-layout:fixed;border-collapse:collapse;margin-top:8px;font-family:'Open Sans',sans-serif;">
            <colgroup>
              <col style="width:54.00%;">
              <col style="width:23.00%;">
              <col style="width:23.00%;">
            </colgroup>
            <thead>
              <tr>
                <th style="text-align:left;background:${ground};color:${ink};border-top:1px solid ${ink};border-bottom:1.5px solid ${ink};padding:8px 10px;font-size:12px;">Document</th>
                <th style="text-align:left;background:${ground};color:${ink};border-top:1px solid ${ink};border-bottom:1.5px solid ${ink};padding:8px 10px;font-size:12px;">Requirement</th>
                <th style="text-align:left;background:${ground};color:${ink};border-top:1px solid ${ink};border-bottom:1.5px solid ${ink};padding:8px 10px;font-size:12px;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${ast.attachments
                .map(
                  (a) =>
                    `<tr>
                      <td style="border-bottom:1px solid ${rule};padding:7px 10px;font-size:13px;color:${ink};">${escapeHtml(a.label)}</td>
                      <td style="border-bottom:1px solid ${rule};padding:7px 10px;font-size:13px;color:${ink};">${a.required ? 'Required' : 'Optional'}</td>
                      <td style="border-bottom:1px solid ${rule};padding:7px 10px;font-size:13px;color:${ink};">${escapeHtml(a.status)}</td>
                    </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>`
      : '';

  const parsedAmount = parseInt(meta.amount_requested || '0', 10);
  const displayAmount =
    amountLabel?.trim() ||
    (parsedAmount > 0 ? `$${parsedAmount.toLocaleString('en-US')}` : 'To be confirmed');

  return `<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(meta.title || 'Grant Proposal')} - ${escapeHtml(meta.funder_name || nonprofit.name)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Open+Sans:wght@400;600&display=swap');
    @page { margin: 0.75in; }
    body { font-family: 'Open Sans', sans-serif; max-width: 800px; margin: 0 auto; padding: 40px; background: ${ground}; color: ${ink}; line-height: 1.65; }
    .cover-page { border-bottom: 2px solid ${accentHex}; padding-bottom: 24px; margin-bottom: 28px; }
    .org-eyebrow { font-size: 12px; font-weight: 700; color: ${accentHex}; letter-spacing: 1.4px; text-transform: uppercase; margin-bottom: 8px; }
    h1 { font-family: 'Merriweather', serif; font-size: 26px; margin: 8px 0 6px; color: ${ink}; }
    .subtitle { color: ${caption}; font-size: 15px; }
    .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; background: ${ground}; border: 1px solid ${rule}; padding: 18px 20px; border-radius: 4px; margin-bottom: 28px; font-size: 13px; }
    .meta-item label { font-weight: 700; color: ${caption}; font-size: 11px; letter-spacing: 0.6px; display: block; margin-bottom: 4px; }
    .meta-item span { font-size: 15px; font-weight: 600; color: ${ink}; }
    .toc { margin-bottom: 36px; padding: 16px 20px; border: 1px solid ${rule}; border-radius: 4px; }
    .toc h3 { margin: 0 0 10px; font-size: 12px; letter-spacing: 0.8px; text-transform: uppercase; color: ${caption}; }
    .toc ul { list-style: none; margin: 0; padding: 0; }
    .section { margin-bottom: 34px; page-break-inside: avoid; }
    .section h2 { font-family: 'Merriweather', serif; font-size: 17px; color: ${ink}; border-left: 3px solid ${accentHex}; padding-left: 14px; margin-bottom: 14px; }
    .section-content { text-align: left; white-space: pre-wrap; font-size: 14px; color: ${ink}; }
    .certification { margin-top: 40px; padding: 20px; border: 1px solid ${rule}; background: ${ground}; border-radius: 4px; page-break-inside: avoid; font-size: 13px; }
    .sig-row { display: grid; grid-template-columns: 2fr 1fr; gap: 24px; margin-top: 28px; }
    .sig-line { border-top: 1px solid ${ink}; padding-top: 6px; font-size: 12px; color: ${caption}; }
    .footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid ${rule}; font-size: 11px; color: ${caption}; text-align: center; }
    @media print { body { padding: 0; } .no-print { display: none; } .page-break { page-break-before: always; } thead { display: table-header-group; } }
  </style>
</head>
<body>
  <div class="cover-page">
    <div class="org-eyebrow">${escapeHtml(nonprofit.name)} · Grant Application Packet</div>
    <h1>${escapeHtml(meta.title || 'Grant Proposal')}</h1>
    <div class="subtitle">Prepared for ${escapeHtml(meta.funder_name || 'Foundation Partner')}</div>
  </div>
  <div class="meta">
    <div class="meta-item"><label>APPLICANT ORGANIZATION</label><span>${escapeHtml(nonprofit.name)}</span></div>
    <div class="meta-item"><label>FUNDER / PROGRAM</label><span>${escapeHtml(meta.funder_name || 'Foundation')}</span></div>
    <div class="meta-item"><label>AMOUNT REQUESTED</label><span>${escapeHtml(displayAmount)}</span></div>
    <div class="meta-item"><label>SUBMISSION DEADLINE &amp; DATE</label><span>${escapeHtml(meta.deadline || 'TBD')} (Prepared ${escapeHtml(date)})</span></div>
  </div>
  <div class="toc">
    <h3>Packet Contents</h3>
    <ul>
      ${tocItems}
      ${attachments.length > 0 ? `<li style="display:flex;justify-content:space-between;padding:6px 0;font-size:13px;"><span>Appendix: Required Supporting Documents</span><span style="color:${caption};">Checklist</span></li>` : ''}
    </ul>
  </div>
  <div class="page-break"></div>
  ${sectionsHtml}
  ${attachmentsHtml}
  <div class="certification">
    <strong>Authorized Organization Certification</strong>
    <p style="margin:8px 0 0;">I certify that the information contained in this grant application packet is true, complete, and accurate to the best of my knowledge, and that any awarded funds will be used solely for the purposes described herein.</p>
    <div class="sig-row">
      <div class="sig-line">Authorized Representative Signature &amp; Title</div>
      <div class="sig-line">Date</div>
    </div>
  </div>
  <div class="footer">${escapeHtml(nonprofit.name)} · ${escapeHtml(meta.title || 'Grant Proposal')} · Prepared ${escapeHtml(date)}</div>
  <div class="no-print" style="text-align: center; margin-top: 32px;">
    <button onclick="window.print()" style="background: ${accentHex}; color: ${ground}; border: none; padding: 14px 36px; font-size: 15px; font-weight: 600; cursor: pointer; border-radius: 6px;">
      Save as Combined PDF (Ctrl/Cmd + P)
    </button>
  </div>
</body>
</html>`;
}
