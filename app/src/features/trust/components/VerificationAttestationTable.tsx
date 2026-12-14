import React, { useEffect, useState } from 'react';
import type {
  VerificationAttestationRow,
  VerificationSigningKeyRow,
} from '@api/domains/verificationPublic';
import {
  DataListHeader,
  DataListPager,
  useDataList,
  type DataListColumn,
} from '@components/ui/dataList';
import {
  CLAIM_TYPE_LABELS,
  SIGNATURE_MEANING_NOTE,
  SIGNATURE_METHOD_NOTE,
  SIGNATURE_STATUS_ERROR,
  SIGNATURE_STATUS_FAILED,
  SIGNATURE_STATUS_NO_KEY,
  SIGNATURE_STATUS_VALID,
  sourceLabel,
} from '../copy/trustCopy';
import { verifyAttestationInBrowser } from '../utils/verifyAttestationInBrowser';

export interface VerificationAttestationTableProps {
  rows: VerificationAttestationRow[];
  signingKey: VerificationSigningKeyRow | null;
}

/** A ledger paginates past this many attestations for one EIN. */
const PAGE_SIZE = 25;

type AttestationSortKey = 'claim' | 'source' | 'checked' | 'signature';

/** Signature only labels: its cell is the browser check's live result, not a value to order by. */
const COLUMNS: DataListColumn<VerificationAttestationRow, AttestationSortKey>[] = [
  {
    key: 'claim',
    label: 'Claim',
    sortValue: (r) => CLAIM_TYPE_LABELS[r.claim_type] ?? r.claim_type,
  },
  { key: 'source', label: 'Source', sortValue: (r) => sourceLabel(r.source) },
  {
    key: 'checked',
    label: 'Checked',
    sortValue: (r) => new Date(r.checked_at),
    defaultDir: 'desc',
  },
  { key: 'signature', label: 'Signature' },
];

/**
 * One width per column, shared by the header strip and the table's colgroup,
 * so a div header lines up over `<td>` cells under a fixed table layout.
 */
const COLUMN_WIDTHS: Record<AttestationSortKey, string> = {
  claim: '40%',
  source: '24%',
  checked: '18%',
  signature: '18%',
};
const HEADER_WIDTHS = Object.fromEntries(
  Object.entries(COLUMN_WIDTHS).map(([key, width]) => [key, `0 0 ${width}`]),
) as Record<AttestationSortKey, string>;

export function VerificationAttestationTable({
  rows,
  signingKey,
}: VerificationAttestationTableProps) {
  const [verified, setVerified] = useState<Record<string, boolean | 'err'>>({});
  const list = useDataList({ rows, columns: COLUMNS, pageSize: PAGE_SIZE });

  useEffect(() => {
    let cancelled = false;
    if (!signingKey?.public_key || rows.length === 0) {
      setVerified({});
      return undefined;
    }

    const run = async () => {
      const next: Record<string, boolean | 'err'> = {};
      for (const r of rows) {
        try {
          const ok = await verifyAttestationInBrowser(
            r.claim_value,
            r.signature,
            signingKey.public_key,
          );
          next[r.id] = ok;
        } catch {
          next[r.id] = 'err';
        }
      }
      if (!cancelled) setVerified(next);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [rows, signingKey]);

  if (rows.length === 0) {
    return (
      <p style={{ color: '#64748b', fontSize: 15, lineHeight: 1.6, margin: 0 }}>
        No active Mind Light attestations for this EIN yet. This is normal before the first
        successful public-data ingest, or when the organization is outside the scope of our current
        IRS snapshot pipeline.
      </p>
    );
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <DataListHeader
        columns={COLUMNS}
        sort={list.sort}
        onToggleSort={list.onToggleSort}
        widths={HEADER_WIDTHS}
        style={{ gap: 0, padding: '0.75rem 0.5rem', borderBottom: '1px solid #e2e8f0' }}
      />
      <table
        style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, tableLayout: 'fixed' }}
      >
        <colgroup>
          {COLUMNS.map((c) => (
            <col key={c.key} style={{ width: COLUMN_WIDTHS[c.key] }} />
          ))}
        </colgroup>
        <tbody>
          {list.rows.map((r) => (
            <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
              <td style={{ padding: '0.85rem 0.5rem', verticalAlign: 'top' }}>
                <div style={{ fontWeight: 600, color: '#0f172a' }}>
                  {CLAIM_TYPE_LABELS[r.claim_type] ?? r.claim_type}
                </div>
                <pre
                  style={{
                    margin: '0.35rem 0 0',
                    fontSize: 11,
                    color: '#64748b',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  }}
                >
                  {JSON.stringify(r.claim_value)}
                </pre>
              </td>
              <td style={{ padding: '0.85rem 0.5rem', verticalAlign: 'top', color: '#334155' }}>
                <div>{sourceLabel(r.source)}</div>
                {r.source_version ? (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>Snapshot: {r.source_version}</div>
                ) : null}
                {r.source_url ? (
                  <a
                    href={r.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: 12, color: '#0369a1' }}
                  >
                    Official source
                  </a>
                ) : null}
              </td>
              <td
                style={{
                  padding: '0.85rem 0.5rem',
                  verticalAlign: 'top',
                  color: '#334155',
                  whiteSpace: 'nowrap',
                }}
              >
                {new Date(r.checked_at).toLocaleString()}
              </td>
              <td style={{ padding: '0.85rem 0.5rem', verticalAlign: 'top' }}>
                {!signingKey ? (
                  <span style={{ color: '#94a3b8' }}>{SIGNATURE_STATUS_NO_KEY}</span>
                ) : verified[r.id] === true ? (
                  <span style={{ color: '#15803d', fontWeight: 600 }}>
                    {SIGNATURE_STATUS_VALID}
                  </span>
                ) : verified[r.id] === false ? (
                  <span style={{ color: '#b91c1c', fontWeight: 600 }}>
                    {SIGNATURE_STATUS_FAILED}
                  </span>
                ) : verified[r.id] === 'err' ? (
                  <span style={{ color: '#b45309' }}>{SIGNATURE_STATUS_ERROR}</span>
                ) : (
                  <span style={{ color: '#94a3b8' }}>…</span>
                )}
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  Key: {r.signing_key_id}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {list.totalPages > 1 && (
        <DataListPager
          page={list.page}
          totalPages={list.totalPages}
          rangeStart={list.rangeStart}
          rangeEnd={list.rangeEnd}
          total={list.total}
          onPrev={list.onPrev}
          onNext={list.onNext}
          noun="attestations"
        />
      )}
      <p style={{ fontSize: 12, color: '#64748b', lineHeight: 1.6, margin: '0.85rem 0 0' }}>
        {SIGNATURE_METHOD_NOTE} {SIGNATURE_MEANING_NOTE}
      </p>
    </div>
  );
}
