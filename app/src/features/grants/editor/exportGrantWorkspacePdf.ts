/**
 * exportGrantWorkspacePdf (Wave 3) — funder-format PDF export for the v2 grant
 * workspace.
 *
 * The v2 workspace is backed by `grant_application_sections` (with a `kind`),
 * which is a different model from the legacy GrantWriterModal templates. This
 * adapter maps the live v2 sections onto the shared PDF builder
 * (buildGrantProposalPdfHtml) so every section kind renders: narrative kinds as
 * text, and `data_table` kinds as a real funder-format HTML table whose rows are
 * read from `grant_data_tables` via @api.
 *
 * It reuses the existing print-to-PDF mechanism (open a window, write the HTML,
 * let the user Save as PDF) rather than introducing a new export stack.
 */

import { grantDataTablesApi } from '@api';
import {
  buildGrantProposalPdfHtml,
  type PdfDataTablesMap,
} from './GrantWriterModal/buildGrantProposalPdfHtml';
import { readDocumentChecklist } from '../workspace-v2/grant/export/exportPipeline';
import type {
  GrantMetaState,
  GrantSectionDef,
  GrantTemplateDef,
  NonprofitRef,
  ContentState,
} from './GrantWriterModal/types';
import type { GrantSection } from '../hooks/useGrantSections';

export interface ExportGrantWorkspacePdfArgs {
  sections: GrantSection[];
  grantName: string;
  funderName?: string;
  deadline?: string | null;
  amountRequested?: string | null;
  documentChecklist?: unknown;
  nonprofitId: string;
  nonprofitName: string;
  /** Opens the print window; injectable for tests. Defaults to window.open. */
  openWindow?: (url: string, target: string) => Window | null;
}

export interface ExportGrantWorkspacePdfResult {
  ok: boolean;
  /** Reason when ok is false (e.g. popup blocked). */
  error?: string;
}

/** Build the legacy template/content/dataTables shape from v2 sections. */
async function adaptSections(sections: GrantSection[]): Promise<{
  template: GrantTemplateDef;
  content: ContentState;
  dataTables: PdfDataTablesMap;
}> {
  const ordered = [...sections].sort((a, b) => a.order_index - b.order_index);
  const sectionDefs: GrantSectionDef[] = ordered.map((s) => ({
    id: s.id,
    label: s.title,
    placeholder: '',
  }));
  const content: ContentState = {};
  const dataTables: PdfDataTablesMap = {};

  for (const s of ordered) {
    if (s.kind === 'data_table') {
      const { data } = await grantDataTablesApi.get(s.id);
      dataTables[s.id] = {
        columns: Array.isArray(data?.columns) ? data!.columns : [],
        rows: Array.isArray(data?.rows) ? data!.rows : [],
      };
    } else {
      content[s.id] = s.draft_content ?? '';
    }
  }

  const template: GrantTemplateDef = {
    id: 'workspace-v2',
    name: 'Grant Application',
    icon: null,
    description: '',
    sections: sectionDefs,
  };
  return { template, content, dataTables };
}

/**
 * Export the current v2 application as a funder-format PDF. Returns `ok: false`
 * with a reason when the print window cannot be opened (popup blocked).
 */
export async function exportGrantWorkspacePdf(
  args: ExportGrantWorkspacePdfArgs,
): Promise<ExportGrantWorkspacePdfResult> {
  const open = args.openWindow ?? ((url, target) => window.open(url, target));
  const printWindow = open('', '_blank');
  if (!printWindow) {
    return { ok: false, error: 'Popup blocked. Allow popups to export the PDF.' };
  }

  const { template, content, dataTables } = await adaptSections(args.sections);
  const meta: GrantMetaState = {
    funder_name: args.funderName ?? '',
    amount_requested: '',
    deadline: args.deadline ?? '',
    title: args.grantName,
  };
  const nonprofit: NonprofitRef = { id: args.nonprofitId, name: args.nonprofitName };

  const html = buildGrantProposalPdfHtml({
    meta,
    nonprofit,
    selectedTemplate: template,
    content,
    date: new Date().toLocaleDateString(),
    dataTables,
    attachments: readDocumentChecklist(args.documentChecklist),
    amountLabel: args.amountRequested ?? null,
  });

  printWindow.document.write(html);
  printWindow.document.close();
  return { ok: true };
}
