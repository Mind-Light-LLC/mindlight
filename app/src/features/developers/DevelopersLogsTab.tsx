import React, { useCallback, useEffect, useRef, useState } from 'react';
import { developerApi, type ApiRequestLogEntry, type DeveloperApiKey } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { errorText, formatDateTime, statusTone } from './developersFormat';
import {
  API_DOCS_URL,
  DEV_THEME,
  buttonStyle,
  cellStyle,
  headCellStyle,
  mutedText,
  pillStyle,
} from './developersStyles';

const PAGE_SIZE = 50;
const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'errors', label: 'Errors' },
];

type Filters = { keyId: string; onlyErrors: boolean };

export function DevelopersLogsTab({ nonprofitId }: { nonprofitId: string }) {
  const request = useRef(0);
  const [filters, setFilters] = useState<Filters>({ keyId: '', onlyErrors: false });
  const [keys, setKeys] = useState<DeveloperApiKey[]>([]);
  const [rows, setRows] = useState<ApiRequestLogEntry[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void developerApi.listApiKeys(nonprofitId).then((result) => {
      if (live && result.data) setKeys(result.data);
    });
    return () => {
      live = false;
    };
  }, [nonprofitId]);

  const fetchPage = useCallback(
    async (before: string | null) => {
      const current = ++request.current;
      if (before) setLoadingOlder(true);
      else setLoading(true);
      setError(null);
      const result = await developerApi.listApiRequests({
        nonprofitId,
        keyId: filters.keyId || undefined,
        onlyErrors: filters.onlyErrors,
        before: before ?? undefined,
        limit: PAGE_SIZE,
      });
      if (current !== request.current) return;
      if (result.data) {
        const page = result.data;
        setRows((prev) => (before ? [...prev, ...page.requests] : page.requests));
        setNextBefore(page.nextBefore);
      } else {
        setError(errorText(result.error, 'Could not load requests.'));
      }
      setLoading(false);
      setLoadingOlder(false);
    },
    [nonprofitId, filters],
  );

  useEffect(() => {
    setRows([]);
    setNextBefore(null);
    void fetchPage(null);
    return () => {
      request.current += 1;
    };
  }, [fetchPage]);

  const filtered = filters.keyId !== '' || filters.onlyErrors;

  return (
    <div style={{ display: 'grid', gap: '0.75rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'grid', gap: '0.25rem', fontSize: '0.72rem' }}>
          <span aria-hidden>Key</span>
          <CustomSelect
            aria-label="Key"
            value={filters.keyId}
            options={[
              { value: '', label: 'All keys' },
              ...keys.map((key) => ({
                value: key.id,
                label: `${key.name || 'Unnamed key'} (${key.keyPrefix}…)`,
              })),
            ]}
            onChange={(event) => setFilters((f) => ({ ...f, keyId: event.target.value }))}
          />
        </div>
        <div style={{ display: 'grid', gap: '0.25rem', fontSize: '0.72rem' }}>
          <span aria-hidden>Status</span>
          <CustomSelect
            aria-label="Status"
            value={filters.onlyErrors ? 'errors' : 'all'}
            options={STATUS_OPTIONS}
            onChange={(event) =>
              setFilters((f) => ({ ...f, onlyErrors: event.target.value === 'errors' }))
            }
          />
        </div>
      </div>

      {loading && (
        <p role="status" style={mutedText}>
          Loading requests…
        </p>
      )}
      {!loading && error && (
        <p role="alert" style={{ ...mutedText, color: DEV_THEME.danger }}>
          {error}{' '}
          <button type="button" style={buttonStyle} onClick={() => void fetchPage(null)}>
            Retry loading requests
          </button>
        </p>
      )}
      {!loading && !error && rows.length === 0 && (
        <p style={mutedText}>
          {filtered ? 'No requests match these filters.' : 'No API calls yet.'} Read the docs at{' '}
          <a href={API_DOCS_URL} target="_blank" rel="noreferrer" style={{ color: DEV_THEME.ink }}>
            api.mindlight.studio
          </a>{' '}
          to make your first call.
        </p>
      )}
      {!loading && rows.length > 0 && <RequestTable rows={rows} />}
      {!loading && nextBefore && (
        <button
          type="button"
          style={{ ...buttonStyle, justifySelf: 'start' }}
          disabled={loadingOlder}
          onClick={() => void fetchPage(nextBefore)}
        >
          {loadingOlder ? 'Loading…' : 'Load older'}
        </button>
      )}
    </div>
  );
}

function RequestTable({ rows }: { rows: ApiRequestLogEntry[] }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={headCellStyle}>Time</th>
            <th style={headCellStyle}>Request</th>
            <th style={headCellStyle}>Status</th>
            <th style={headCellStyle}>Latency</th>
            <th style={headCellStyle}>Rows</th>
            <th style={headCellStyle}>Key</th>
            <th style={headCellStyle}>Request id</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.requestId}>
              <td style={{ ...cellStyle, whiteSpace: 'nowrap' }}>
                {formatDateTime(row.createdAt)}
              </td>
              <td style={cellStyle}>
                <code>
                  {row.method} {row.route ?? row.capability ?? 'unknown route'}
                </code>
              </td>
              <td style={cellStyle}>
                <span style={pillStyle(statusTone(row.status))}>{row.status}</span>
              </td>
              <td style={cellStyle}>{row.latencyMs} ms</td>
              <td style={cellStyle}>{row.rowsReturned ?? ''}</td>
              <td style={cellStyle}>
                {row.keyName ?? (row.credentialKind === 'oauth' ? 'OAuth app' : '')}
              </td>
              <td style={{ ...cellStyle, fontSize: '0.68rem', color: DEV_THEME.muted }}>
                <code>{row.requestId}</code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
