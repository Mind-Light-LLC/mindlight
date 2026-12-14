/**
 * The step between mapping a file and writing it.
 *
 * There was no such step. `previewImport` was written and unit tested months
 * ago and nothing ever rendered it, so pressing Import was the only way to find
 * out what a file would do. This renders it, plus the reconciliation, plus
 * every warning the plan raised, and the numbers come from the SAME plan the
 * confirm button sends.
 */

import React from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';

import type { ImportPreview } from './contactResolver';
import type { ImportReconciliation, ImportIssue, IssueGroup } from './importReconciliation';
import type { MappingBinding } from './mappingEngine';

const GOLD = '#D4AF37';

interface ImportReviewPanelProps {
  fileName: string | undefined;
  preview: ImportPreview;
  reconciliation: ImportReconciliation;
  bindings: readonly MappingBinding[];
  importing: boolean;
  error: string | null;
  onBack: () => void;
  onConfirm: () => void;
}

const currency = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div style={{ flex: 1, minWidth: '110px' }}>
    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#000', letterSpacing: '-0.5px' }}>
      {value}
    </div>
    <div
      style={{
        fontSize: '0.68rem',
        fontWeight: 800,
        color: '#888',
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
      }}
    >
      {label}
    </div>
  </div>
);

/** Not-imported rows first, then how dates were read, gaps, flags, columns. */
const GROUP_ORDER: IssueGroup[] = ['not_imported', 'reading', 'gaps', 'flags', 'mapping'];

const WarningRow = ({ issue }: { issue: ImportIssue }) => (
  <li style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', lineHeight: 1.45 }}>
    <AlertTriangle size={15} color="#b45309" style={{ flexShrink: 0, marginTop: '2px' }} />
    <span style={{ fontSize: '0.8rem', color: '#78350f' }}>
      {issue.message}
      {issue.exampleRows && issue.exampleRows.length > 0 && (
        <span style={{ color: '#a16207' }}>
          {' '}
          (row{issue.exampleRows.length > 1 ? 's' : ''} {issue.exampleRows.join(', ')}
          {issue.count > issue.exampleRows.length
            ? ` and ${issue.count - issue.exampleRows.length} more`
            : ''}
          )
        </span>
      )}
    </span>
  </li>
);

export const ImportReviewPanel = ({
  fileName,
  preview,
  reconciliation,
  bindings,
  importing,
  error,
  onBack,
  onConfirm,
}: ImportReviewPanelProps) => {
  const {
    rows_in_file: rowsInFile,
    blank_rows: blankRows,
    rows_not_imported: rowsNotImported,
    amount_in_file: amountInFile,
    amount_not_imported: amountNotImported,
  } = reconciliation.reconciliation;
  const ordered = [...reconciliation.warnings].sort(
    (a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group),
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <div style={{ fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase' }}>
          Review before importing
        </div>
        <div style={{ fontSize: '0.78rem', color: '#777', marginTop: '0.2rem' }}>
          {fileName ? `${fileName}, ` : ''}
          {rowsInFile} row{rowsInFile === 1 ? '' : 's'} read
          {blankRows > 0 ? ` (${blankRows} blank skipped)` : ''}, {bindings.length} column
          {bindings.length === 1 ? '' : 's'} mapped. Row numbers match your spreadsheet: the header
          is row 1.
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          gap: '1rem',
          flexWrap: 'wrap',
          padding: '1.1rem',
          background: '#fafafa',
          border: '1px solid #eee',
          borderRadius: '12px',
        }}
      >
        <Stat label="Donors" value={String(preview.donorCount)} />
        <Stat label="Gifts to import" value={String(preview.giftCount)} />
        <Stat label="Amount to import" value={currency(reconciliation.canonical_totals.amount)} />
        <Stat label="Not imported" value={String(rowsNotImported)} />
      </div>

      {preview.mergedByEmailCount > 0 && (
        <div style={{ fontSize: '0.78rem', color: '#555' }}>
          {preview.mergedByEmailCount} donor
          {preview.mergedByEmailCount === 1 ? ' was' : 's were'} joined across more than one email
          address, so their giving history stays on one record.
        </div>
      )}

      {amountNotImported !== 0 && (
        <div style={{ fontSize: '0.78rem', color: '#555' }}>
          {currency(amountInFile)} in the file = {currency(reconciliation.canonical_totals.amount)}{' '}
          to import + {currency(amountNotImported)} not imported.
        </div>
      )}

      {reconciliation.warnings.length > 0 && (
        <div
          style={{
            padding: '0.9rem 1rem',
            background: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '12px',
          }}
        >
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            {ordered.map((issue, index) => (
              <WarningRow key={`${issue.kind}-${index}`} issue={issue} />
            ))}
          </ul>
        </div>
      )}

      {reconciliation.warnings.length === 0 && (
        <div
          style={{
            display: 'flex',
            gap: '0.6rem',
            alignItems: 'center',
            fontSize: '0.8rem',
            color: '#166534',
          }}
        >
          <CheckCircle2 size={16} /> Every row in this file is accounted for.
        </div>
      )}

      {error && (
        <div
          style={{
            padding: '0.75rem 1rem',
            background: '#fef2f2',
            border: '1px solid #fee2e2',
            borderRadius: '8px',
            color: '#b91c1c',
            fontSize: '0.8rem',
          }}
        >
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <button
          onClick={onBack}
          disabled={importing}
          style={{
            padding: '0.9rem 1.1rem',
            background: '#fff',
            color: '#555',
            border: '1px solid #ddd',
            borderRadius: '12px',
            fontWeight: 800,
            fontSize: '0.8rem',
            cursor: importing ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <ArrowLeft size={16} /> MAPPING
        </button>
        <button
          onClick={onConfirm}
          disabled={importing}
          style={{
            flex: 1,
            padding: '0.9rem',
            background: importing ? '#eee' : GOLD,
            color: importing ? '#aaa' : '#fff',
            border: 'none',
            borderRadius: '12px',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: importing ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.6rem',
            boxShadow: importing ? 'none' : '0 4px 12px rgba(212,175,55,0.2)',
          }}
        >
          {importing ? (
            <>
              <Loader2 size={18} className="spin" /> IMPORTING...
            </>
          ) : (
            <>
              IMPORT {preview.giftCount} GIFT{preview.giftCount === 1 ? '' : 'S'}{' '}
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
