import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import type { LibraryItem } from '@api';
import { typography } from '@styles/tokens';
import type { OfficePreviewKind } from '../utils/fileMimeIcons';
import {
  MAX_PREVIEW_COLS,
  MAX_PREVIEW_ROWS,
  parseOfficePreviewBytes,
  type ParsedOfficePreview,
} from '../utils/officePreviewParser';
import {
  PREVIEW_GOLD,
  PREVIEW_GOLD_SOFT,
  PREVIEW_MUTED,
  PREVIEW_STYLES,
  parseFullSpreadsheetBytes,
  sheetTabButtonStyle,
  slicePagedSheet,
} from './officeSpreadsheetPaging';

interface OfficeTextPreviewProps {
  item: LibraryItem;
  fileUrl: string;
  kind: OfficePreviewKind;
  onDownload: () => void;
}

const MAX_INLINE_PREVIEW_BYTES = 15 * 1024 * 1024;

export default function OfficeTextPreview({
  item,
  fileUrl,
  kind,
  onDownload,
}: OfficeTextPreviewProps) {
  const [state, setState] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [parsed, setParsed] = useState<ParsedOfficePreview | null>(null);
  const [activeSheet, setActiveSheet] = useState(0);
  const [visibleRowLimit, setVisibleRowLimit] = useState(MAX_PREVIEW_ROWS);
  const [visibleColLimit, setVisibleColLimit] = useState(MAX_PREVIEW_COLS);

  useEffect(() => {
    if (item.fileSizeBytes && item.fileSizeBytes > MAX_INLINE_PREVIEW_BYTES) {
      setState('fallback');
      setParsed(null);
      return undefined;
    }

    const controller = new AbortController();
    let cancelled = false;
    setState('loading');
    setParsed(null);
    setActiveSheet(0);
    setVisibleRowLimit(MAX_PREVIEW_ROWS);
    setVisibleColLimit(MAX_PREVIEW_COLS);

    (async () => {
      try {
        const res = await fetch(fileUrl, { signal: controller.signal });
        if (!res.ok) throw new Error('Preview fetch failed');
        const bytes =
          typeof res.arrayBuffer === 'function'
            ? new Uint8Array(await res.arrayBuffer())
            : new TextEncoder().encode(await res.text());
        if (bytes.byteLength > MAX_INLINE_PREVIEW_BYTES) {
          if (!cancelled) setState('fallback');
          return;
        }
        const result =
          kind === 'spreadsheet'
            ? ((await parseFullSpreadsheetBytes(bytes, item.title, item.mimeType)) ??
              (await parseOfficePreviewBytes(bytes, kind, item.title, item.mimeType)))
            : await parseOfficePreviewBytes(bytes, kind, item.title, item.mimeType);
        if (cancelled) return;
        setParsed(result);
        setState(result ? 'ready' : 'fallback');
      } catch {
        if (!cancelled) setState('fallback');
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [fileUrl, kind, item.title, item.mimeType, item.fileSizeBytes]);

  if (state === 'loading') {
    return (
      <div style={{ margin: 'auto', padding: '2rem', color: PREVIEW_MUTED }} role="status">
        Loading document preview...
      </div>
    );
  }

  if (state === 'fallback' || !parsed) {
    return (
      <div
        data-testid="preview-download-fallback"
        style={{ margin: 'auto', textAlign: 'center', padding: '2.5rem 2rem', maxWidth: 380 }}
      >
        <p style={{ fontSize: typography.base, color: PREVIEW_MUTED, margin: '0 0 1rem' }}>
          Inline preview could not load for this file. Download it to view.
        </p>
        <button type="button" onClick={onDownload} style={PREVIEW_STYLES.dlBtn}>
          <Download size={15} aria-hidden />
          Download file
        </button>
      </div>
    );
  }

  if (parsed.mode === 'text') {
    return (
      <div
        data-testid="office-text-preview"
        style={{ width: '100%', padding: '1.5rem', boxSizing: 'border-box', overflow: 'auto' }}
      >
        <article style={PREVIEW_STYLES.article}>
          {parsed.text || 'This document contains no text.'}
          {parsed.truncated ? (
            <p style={{ marginTop: '1rem', fontSize: typography.xs, color: PREVIEW_MUTED }}>
              Preview truncated for length. Download the file to read the complete document.
            </p>
          ) : null}
        </article>
      </div>
    );
  }

  const sheet = parsed.sheets[activeSheet] ?? parsed.sheets[0];
  const { headerRow, bodyRows, shownRows, hiddenRows, hiddenCols } = slicePagedSheet(
    sheet,
    visibleRowLimit,
    visibleColLimit,
  );

  const selectTab = (idx: number) => {
    setActiveSheet(idx);
    setVisibleRowLimit(MAX_PREVIEW_ROWS);
    setVisibleColLimit(MAX_PREVIEW_COLS);
  };

  return (
    <div
      data-testid="office-spreadsheet-preview"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        minHeight: 0,
      }}
    >
      <div role="tablist" aria-label="Spreadsheet sheets" style={PREVIEW_STYLES.tablist}>
        {parsed.sheets.map((entry, idx) => (
          <button
            key={`${entry.name}-${idx}`}
            type="button"
            role="tab"
            aria-label={entry.name}
            aria-selected={idx === activeSheet}
            onClick={() => selectTab(idx)}
            style={sheetTabButtonStyle(idx === activeSheet)}
          >
            <span>{entry.name}</span>
            <span aria-hidden="true" style={{ marginLeft: '0.3rem', opacity: 0.8 }}>
              ({entry.totalRows} rows)
            </span>
          </button>
        ))}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '0.85rem 1rem' }}>
        {!sheet || sheet.rows.length === 0 ? (
          <p style={{ margin: 0, fontSize: typography.sm, color: PREVIEW_MUTED }}>
            This sheet is empty.
          </p>
        ) : (
          <table style={PREVIEW_STYLES.table}>
            <thead>
              <tr>
                {headerRow.map((cell, colIdx) => (
                  <th key={colIdx} scope="col" style={PREVIEW_STYLES.th}>
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {row.map((cell, colIdx) => (
                    <td key={colIdx} style={PREVIEW_STYLES.td}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hiddenRows > 0 || hiddenCols > 0 ? (
          <div
            data-testid="spreadsheet-paging-footer"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '0.55rem',
              marginTop: '0.65rem',
            }}
          >
            <p style={{ margin: 0, fontSize: typography.xs, color: PREVIEW_MUTED }}>
              {hiddenRows > 0
                ? `Showing first ${shownRows} of ${sheet.totalRows} rows (${hiddenRows} more in file). `
                : ''}
              {hiddenCols > 0
                ? `Showing first ${visibleColLimit} of ${sheet.totalCols} columns. `
                : ''}
              Download the file to view everything.
            </p>
            {hiddenRows > 0 ? (
              <>
                <button
                  type="button"
                  data-testid="spreadsheet-show-next-rows"
                  onClick={() =>
                    setVisibleRowLimit((prev) => Math.min(sheet.totalRows, prev + MAX_PREVIEW_ROWS))
                  }
                  style={PREVIEW_STYLES.pageBtn}
                >
                  Show next 200 rows
                </button>
                <button
                  type="button"
                  data-testid="spreadsheet-load-all-rows"
                  onClick={() => setVisibleRowLimit(sheet.totalRows)}
                  style={{
                    ...PREVIEW_STYLES.pageBtn,
                    background: PREVIEW_GOLD_SOFT,
                    borderColor: PREVIEW_GOLD,
                  }}
                >
                  Load all rows
                </button>
              </>
            ) : null}
            {hiddenCols > 0 ? (
              <button
                type="button"
                data-testid="spreadsheet-show-all-cols"
                onClick={() => setVisibleColLimit(sheet.totalCols)}
                style={PREVIEW_STYLES.pageBtn}
              >
                Show all columns
              </button>
            ) : null}
          </div>
        ) : sheet && sheet.totalRows > MAX_PREVIEW_ROWS ? (
          <p style={{ margin: '0.65rem 0 0', fontSize: typography.xs, color: PREVIEW_MUTED }}>
            Showing all {sheet.totalRows} rows in {sheet.name}.
          </p>
        ) : null}
      </div>
    </div>
  );
}
