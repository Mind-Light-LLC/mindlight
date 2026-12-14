/**
 * Funder report: the last leg of the operating loop, and the only artifact in it
 * that leaves the building.
 *
 * The model and the PDF live in `src/lib/export/` with the other exporters. What
 * lives here is the workspace half: turning what the org holds into the report
 * inputs, and the button that exports it.
 */
import { lazy } from 'react';
export { default as GrantReportExportButton } from './GrantReportExportButton';
export type { GrantReportExportButtonProps } from './GrantReportExportButton';
export {
  assembleFunderReportInput,
  derivePeriod,
  fundedProgramIds,
} from './assembleFunderReportInput';
export type { AssembleArgs, GrantRecordLike } from './assembleFunderReportInput';
/**
 * Save and read saved report revisions with the contract checks the grant
 * workspace applies. Loaded on the click that needs it, like the builder
 * below, so a workspace that only lists reports never carries the validator.
 */
export async function loadReportRequests() {
  // eslint-disable-next-line no-restricted-syntax -- Report-only validation stays outside the existing finance bundle.
  const requests = await import('./report-workspace/ui/reportRequests');
  return { makeCreateRequest: requests.makeCreateRequest, saveReport: requests.saveReport };
}
export async function loadGrantReportSnapshotBuilder() {
  // eslint-disable-next-line no-restricted-syntax -- Report-only validation stays outside the existing grants bundle.
  const model = await import('./report-workspace/model/buildGrantReportSnapshot');
  return model.buildGrantReportSnapshot;
}
export type {
  GrantReportSnapshotSetup,
  GrantReportSnapshotResult,
} from './report-workspace/model/types';
export type { GrantReportWorkspaceProps } from './report-workspace/GrantReportWorkspace';
/**
 * The report editor (TipTap) and the PDF and Word exporters with their embedded
 * fonts ride along with the workspace. Loading it lazily keeps them out of the
 * Financials chunk until an operator opens Grant reports (bundle gate, 2026-09-11).
 */
async function loadGrantReportWorkspace() {
  // eslint-disable-next-line no-restricted-syntax -- The editor and document exporters load only when Grant reports opens.
  const module = await import('./report-workspace/GrantReportWorkspace');
  return { default: module.GrantReportWorkspace };
}
export const GrantReportWorkspace = lazy(loadGrantReportWorkspace);
