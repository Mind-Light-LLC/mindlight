import React, { useState } from 'react';
import { financialsApi, grantAllocationsApi, programOutcomesApi, programsApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { downloadFunderReport } from '@lib/export/funderReportPDF';
import { buildFunderReport } from '@lib/export/funderReport/model';
import {
  buildFunderReportCanonicalDocument,
  downloadExportBlob,
  renderCanonicalDocumentDocx,
} from '@lib/export/canonicalDocx';
import { letterheadFrom, type LetterheadSource } from '@lib/export/reportStandards';

import {
  assembleFunderReportInput,
  type GrantRecordLike,
  type TransactionRowLike,
} from './assembleFunderReportInput';

export interface GrantReportExportButtonProps {
  nonprofitId: string;
  /** The grant this report covers. Its id keys the allocation read. */
  grantId: string;
  /** The grant record the caller already holds; nothing here refetches it. */
  grant?: GrantRecordLike | null;
  organizationName: string;
  /** The logo and letterhead source for the organization. */
  nonprofit?: (LetterheadSource & { id?: string; name?: string; logo_url?: string | null }) | null;
  /** Written by a person, in the workspace. Never generated. */
  narrative?: { activities?: string; challenges?: string };
  /** Renders the editable Word (.docx) twin button alongside the PDF export. */
  includeDocxTwin?: boolean;
  /** Keeps the Word twin free of software marks for external funder delivery. */
  zeroFingerprint?: boolean;
  style?: React.CSSProperties;
}

const LIST_ROW_CAP = 500;

function readCoverage(
  error: unknown,
  rows: readonly unknown[],
  hasMore?: boolean,
): 'complete' | 'partial' | 'failed' {
  if (error) return 'failed';
  if (hasMore || rows.length >= LIST_ROW_CAP) return 'partial';
  return 'complete';
}

/**
 * Export the grant report a funder reads in PDF or editable Word (.docx).
 *
 * The report is assembled from what the workspace holds and nothing else: a
 * figure with no supporting rows prints "Not recorded" instead of a zero, and
 * reads run under the caller's session and RLS. Nothing here writes.
 */
const GrantReportExportButton = ({
  nonprofitId,
  grantId,
  grant = null,
  organizationName,
  nonprofit = null,
  narrative,
  includeDocxTwin = true,
  zeroFingerprint = true,
  style,
}: GrantReportExportButtonProps) => {
  const toast = useToast();
  const [busyFormat, setBusyFormat] = useState<'pdf' | 'docx' | null>(null);

  const run = async (format: 'pdf' | 'docx') => {
    setBusyFormat(format);
    try {
      const [allocationsRes, programsRes, transactionsRes] = await Promise.all([
        grantAllocationsApi.listForGrant(grantId),
        programsApi.list(nonprofitId),
        financialsApi.listTransactions(nonprofitId),
      ]);

      if (allocationsRes.error) {
        toast.error('The grant report was not created: allocations could not be read.');
        return;
      }

      const allocations = allocationsRes.data ?? [];
      const programIds = allocations
        .filter((a) => a.status === 'approved')
        .map((a) => a.program_id)
        .filter((id): id is string => typeof id === 'string');

      const outcomesRes = await programOutcomesApi.listForPrograms(nonprofitId, programIds);
      if (outcomesRes.error) {
        toast.error('The grant report was not created: outcomes could not be read.');
        return;
      }

      const programs = (programsRes.data?.programs ?? []) as { id: string; name: string }[];
      const transactions = (transactionsRes.data ?? []) as TransactionRowLike[];
      const outcomes = outcomesRes.data ?? [];

      const allocationRead = readCoverage(allocationsRes.error, allocations);
      const programRead = readCoverage(programsRes.error, programs);
      const transactionRead = readCoverage(
        transactionsRes.error,
        transactions,
        Boolean((transactionsRes as { hasMore?: boolean }).hasMore),
      );
      const outcomeRead = readCoverage(outcomesRes.error, outcomes);

      const input = assembleFunderReportInput({
        nonprofitId,
        grantId,
        organizationName,
        grant,
        allocations,
        programs,
        outcomes,
        transactions,
        allocationRead,
        programRead,
        transactionRead,
        outcomeRead,
        narrative,
      });

      if (format === 'pdf') {
        await downloadFunderReport({ ...input, nonprofit });
      } else {
        const model = buildFunderReport(input);
        const letterhead = letterheadFrom(
          nonprofit ? { name: organizationName, ...nonprofit } : { name: organizationName },
        );
        const ast = buildFunderReportCanonicalDocument(model, letterhead, { zeroFingerprint });
        const blob = await renderCanonicalDocumentDocx(ast, {
          pageSize: letterhead.standards.pageSize,
          zeroFingerprint,
        });
        const orgSlug = (organizationName || 'Organization').replace(/\s+/g, '_');
        const funderSlug = (input.funderName || 'Funder').replace(/\s+/g, '_');
        downloadExportBlob(blob, `${orgSlug}_Grant_Report_${funderSlug}.docx`);
      }

      const thin =
        allocationRead !== 'complete' ||
        programRead !== 'complete' ||
        transactionRead !== 'complete' ||
        outcomeRead !== 'complete'
          ? 'Some figures could not be read and print as Not recorded.'
          : null;
      if (thin) toast.partial('Grant report downloaded.', thin);
      else toast.success('Grant report downloaded.');
    } catch {
      toast.error('The grant report was not created.');
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void run('pdf')}
        disabled={busyFormat !== null}
        style={style}
      >
        {busyFormat === 'pdf' ? 'Building report...' : 'Grant report (PDF)'}
      </button>
      {includeDocxTwin && (
        <button
          type="button"
          onClick={() => void run('docx')}
          disabled={busyFormat !== null}
          style={style}
        >
          {busyFormat === 'docx' ? 'Building Word...' : 'Grant report (.docx)'}
        </button>
      )}
    </>
  );
};

export default GrantReportExportButton;
