import { integrationsApi } from '@api';
import type { CommitCanonicalIntakeParams, ConnectorCustodyMode } from '@api/domains/integrations';
import { publishCsvPortProgress, type CsvPortProgressEvent } from './csvPortProgressStore';

export const DEFAULT_CSV_BATCH_SIZE = 2000;

interface CsvSpanIndex {
  headerStart: number;
  headerEnd: number;
  rowStarts: Int32Array;
  rowEnds: Int32Array;
  rowCount: number;
}

function isBlankSlice(text: string, start: number, end: number): boolean {
  for (let i = start; i < end; i++) {
    const code = text.charCodeAt(i);
    if (code !== 32 && code !== 9 && code !== 44 && code !== 13 && code !== 10) return false;
  }
  return true;
}

const stripBom = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

export function scanCsvRecordSpans(csvText: string): CsvSpanIndex {
  const cleanText = stripBom(csvText);
  const len = cleanText.length;
  let [cap, rowCount, headerStart, headerEnd] = [4096, 0, -1, -1];
  let [starts, ends] = [new Int32Array(cap), new Int32Array(cap)];

  const pushSpan = (s: number, e: number) => {
    if (e <= s || isBlankSlice(cleanText, s, e)) return;
    if (headerStart === -1) {
      [headerStart, headerEnd] = [s, e];
      return;
    }
    if (rowCount >= cap) {
      cap *= 2;
      const [nextS, nextE] = [new Int32Array(cap), new Int32Array(cap)];
      nextS.set(starts);
      nextE.set(ends);
      [starts, ends] = [nextS, nextE];
    }
    [starts[rowCount], ends[rowCount]] = [s, e];
    rowCount += 1;
  };

  let [lineStart, inQuotes] = [0, false];
  for (let i = 0; i < len; i++) {
    const ch = cleanText.charCodeAt(i);
    if (ch === 34) {
      if (inQuotes && i + 1 < len && cleanText.charCodeAt(i + 1) === 34) i += 1;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && (ch === 10 || ch === 13)) {
      pushSpan(lineStart, i);
      if (ch === 13 && i + 1 < len && cleanText.charCodeAt(i + 1) === 10) i += 1;
      lineStart = i + 1;
    }
  }
  if (lineStart < len) pushSpan(lineStart, len);
  return {
    headerStart,
    headerEnd,
    rowStarts: starts.subarray(0, rowCount),
    rowEnds: ends.subarray(0, rowCount),
    rowCount,
  };
}

export function parseCsvRecordCells(text: string, start: number, end: number): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  let i = start;
  while (i < end) {
    const ch = text.charCodeAt(i);
    if (inQuotes) {
      if (ch === 34) {
        if (i + 1 < end && text.charCodeAt(i + 1) === 34) {
          cur += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        cur += text[i];
      }
    } else if (ch === 34 && cur.length === 0) {
      inQuotes = true;
    } else if (ch === 44) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += text[i];
    }
    i += 1;
  }
  cells.push(cur.trim());
  return cells;
}

function materializeBatch(
  cleanText: string,
  headers: readonly string[],
  index: CsvSpanIndex,
  fromRow: number,
  toRow: number,
): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (let r = fromRow; r < toRow; r++) {
    const cells = parseCsvRecordCells(cleanText, index.rowStarts[r], index.rowEnds[r]);
    const rec: Record<string, unknown> = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c++) {
      const val = cells[c] ?? '';
      if (val.length > 0) hasValue = true;
      rec[headers[c]] = val;
    }
    if (hasValue) out.push(rec);
  }
  return out;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export interface RunChunkedCsvPortParams {
  nonprofitId: string;
  provider: string;
  providerName?: string;
  csvText?: string;
  file?: { text: () => Promise<string> };
  headers?: string[];
  rows?: Array<Record<string, unknown>>;
  batchSize?: number;
  domain?: string;
  profileKey?: string;
  custody?: ConnectorCustodyMode;
  commitBatch?: (
    params: CommitCanonicalIntakeParams,
  ) => Promise<{ data?: unknown; error?: unknown }>;
  onProgress?: (event: CsvPortProgressEvent) => void;
}

export interface ChunkedCsvPortResult {
  provider: string;
  providerName: string;
  totalRows: number;
  rowsProcessed: number;
  totalSlices: number;
  quarantinedCount: number;
  counts: Record<string, number>;
  syncRunId: string | null;
  persisted?: boolean;
  persistedRowCount?: number;
  status?: 'completed' | 'validated_preview_only';
}

export async function runChunkedCsvPort(
  params: RunChunkedCsvPortParams,
): Promise<ChunkedCsvPortResult> {
  const key = params.provider.trim().toLowerCase();
  const providerName =
    params.providerName?.trim() ||
    key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const batchSize = Math.max(1, Math.floor(params.batchSize ?? DEFAULT_CSV_BATCH_SIZE));
  const commit = params.commitBatch ?? ((p) => integrationsApi.commitCanonicalIntake(p));

  let headers: string[] = [];
  let totalRows = 0;
  let getSliceRows: (from: number, to: number) => Array<Record<string, unknown>>;

  if (Array.isArray(params.headers) && Array.isArray(params.rows)) {
    headers = params.headers.map((h) => h.trim()).filter(Boolean);
    const preRows = params.rows;
    totalRows = preRows.length;
    getSliceRows = (from, to) => preRows.slice(from, to);
  } else {
    const cleanText = stripBom(params.csvText ?? (params.file ? await params.file.text() : ''));
    const spanIndex = scanCsvRecordSpans(cleanText);
    if (spanIndex.headerStart !== -1) {
      headers = parseCsvRecordCells(cleanText, spanIndex.headerStart, spanIndex.headerEnd).filter(
        Boolean,
      );
    }
    totalRows = spanIndex.rowCount;
    getSliceRows = (from, to) => materializeBatch(cleanText, headers, spanIndex, from, to);
  }

  if (headers.length === 0 || totalRows === 0)
    throw new Error(`No rows found in ${providerName} CSV export.`);

  const totalSlices = Math.max(1, Math.ceil(totalRows / batchSize));
  let [rowsProcessed, quarantinedCount, syncRunId] = [0, 0, null as string | null];
  let [sawUnpersisted, persistedRowsTotal] = [false, 0];
  const counts: Record<string, number> = {};

  const emit = (
    status: CsvPortProgressEvent['status'],
    sliceIndex: number,
    errorMessage?: string,
    previewOnly = false,
  ) => {
    const evt: CsvPortProgressEvent = {
      provider: key,
      providerName,
      status,
      rowsProcessed,
      totalRows,
      sliceIndex,
      totalSlices,
      quarantinedCount,
      ...(previewOnly ? { persisted: false, persistedRowCount: 0 } : {}),
      ...(params.custody ? { custody: params.custody } : {}),
      syncRunId,
      ...(errorMessage ? { errorMessage } : {}),
    };
    publishCsvPortProgress(evt);
    params.onProgress?.(evt);
  };

  emit('running', 1);

  for (let s = 0; s < totalSlices; s++) {
    const sliceNumber = s + 1;
    const sliceRows = getSliceRows(s * batchSize, Math.min(totalRows, (s + 1) * batchSize));
    if (sliceRows.length === 0) continue;

    const res = await commit({
      nonprofitId: params.nonprofitId,
      provider: key,
      headers,
      rows: sliceRows,
      ...(params.domain ? { domain: params.domain } : {}),
      ...(params.profileKey ? { profileKey: params.profileKey } : {}),
      ...(params.custody ? { custody: params.custody } : {}),
      sliceIndex: sliceNumber,
      totalSlices,
      ...(syncRunId ? { syncRunId } : {}),
    });

    const data = isRec(res?.data) ? res.data : null;
    const errVal = res?.error ?? data?.error;
    if (errVal) {
      const msg =
        errVal instanceof Error
          ? errVal.message
          : typeof errVal === 'string'
            ? errVal
            : `Failed on CSV batch ${sliceNumber} of ${totalSlices}`;
      emit('failed', sliceNumber, msg);
      throw new Error(msg);
    }

    if (typeof data?.syncRunId === 'string' && data.syncRunId.trim())
      syncRunId = data.syncRunId.trim();
    const unpersistedSlice =
      data?.persisted === false ||
      data?.status === 'validated_preview_only' ||
      (typeof data?.persistedRowCount === 'number' && data.persistedRowCount === 0);
    if (unpersistedSlice) {
      sawUnpersisted = true;
    } else {
      const written =
        typeof data?.persistedRowCount === 'number'
          ? Math.max(0, Math.floor(data.persistedRowCount))
          : sliceRows.length;
      persistedRowsTotal += written;
    }
    const qSlice = Array.isArray(data?.rejected)
      ? data.rejected.length
      : Number(data?.quarantinedCount ?? data?.quarantined_count ?? 0) || 0;
    quarantinedCount += Math.max(0, Math.floor(qSlice));
    for (const [ck, cv] of Object.entries(isRec(data?.counts) ? data.counts : {})) {
      if (typeof cv === 'number' && Number.isFinite(cv) && cv > 0)
        counts[ck] = (counts[ck] ?? 0) + Math.floor(cv);
    }
    rowsProcessed += sliceRows.length;
    const isFinal = sliceNumber === totalSlices;
    const previewOnly = sawUnpersisted && persistedRowsTotal === 0;
    emit(
      isFinal ? (previewOnly ? 'validated_preview_only' : 'completed') : 'running',
      sliceNumber,
      undefined,
      isFinal && previewOnly,
    );
  }

  const previewOnly = sawUnpersisted && persistedRowsTotal === 0;
  return {
    provider: key,
    providerName,
    totalRows,
    rowsProcessed,
    totalSlices,
    quarantinedCount,
    counts,
    syncRunId,
    ...(previewOnly
      ? { persisted: false, persistedRowCount: 0, status: 'validated_preview_only' as const }
      : {}),
  };
}
