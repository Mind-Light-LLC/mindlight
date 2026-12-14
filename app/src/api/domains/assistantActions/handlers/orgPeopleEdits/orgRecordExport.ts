import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { orgLocalDate } from '@lib/orgLocalDate';
import { orgDocumentsApi } from '../../../orgDocuments';

const NOT_APPROVED_EXPORT =
  'This export runs only after it is approved from the approval card, so no archive was generated.';

function downloadExportBundleInBrowser(
  serializedJson: string,
  nonprofitId: string,
  exportedAt: string,
): void {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return;
  }
  const safeId =
    nonprofitId
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'org';
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(exportedAt) ? exportedAt.slice(0, 10) : orgLocalDate();
  const filename = `mindlight-org-record-${safeId}-${datePart}.json`;
  const blob = new Blob([serializedJson], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url);
  }
}

/**
 * `org_record_export`: runs after an organization owner or admin approves the card,
 * invoking `orgDocumentsApi.exportOrganizationRecord` fail-closed and returning the
 * SHA-256 verification digest and reconciled row counts.
 */
export const orgRecordExport: AssistantActionHandler = async (payload, nonprofitId) => {
  if (payload.executeImmediately !== true) {
    return {
      success: false,
      data: null,
      message: NOT_APPROVED_EXPORT,
    };
  }

  const trimmedId = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!trimmedId) {
    return {
      success: false,
      data: null,
      message: 'No active organization workspace was found to export.',
    };
  }

  const result = await orgDocumentsApi.exportOrganizationRecord(trimmedId, { format: 'json' });
  if (result.error || !result.data) {
    return {
      success: false,
      data: null,
      message: `Could not export organization record: ${result.error?.message || 'Export failed.'}`,
    };
  }

  const { bundle, sha256, exportedAt, tablesExported, totalRows } = result.data;
  downloadExportBundleInBrowser(JSON.stringify(bundle, null, 2), trimmedId, exportedAt);

  return {
    success: true,
    data: result.data,
    message: `Exported portable organization record (**${tablesExported} tables**, **${totalRows} total rows** at ${exportedAt}). Verification SHA-256: \`${sha256}\`.`,
  };
};
