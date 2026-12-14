import api from '@api/client';

export {
  orgArtifactsApi,
  EMPTY_DOC,
  type OrgArtifact,
  type OrgArtifactSummary,
  type OrgArtifactLifecycle,
  type OrgArtifactVisibility,
  type OrgArtifactVersionReason,
  type CreateOrgArtifactInput,
} from './orgArtifacts';
export { orgBrandApi, type OrgBrand } from './orgBrand';
export { orgReportArtifactsApi } from './orgReportArtifacts';

export interface ExportOrganizationRecordOptions {
  format?: 'json';
}

export interface PortableOrgRecordBundle {
  schemaVersion: number;
  nonprofitId: string;
  exportedAt: string;
  archiveId: string | null;
  manifestVersion: number;
  tablesExported: number;
  totalRows: number;
  tableCounts: Record<string, number>;
  archiveSha256: string | null;
  bundleChecksum: string | null;
  signedUrl: string | null;
  storagePath: string | null;
  bytes: number | null;
  retentionDays: number | null;
  records?: Record<string, unknown>;
}

export interface ExportOrganizationRecordResult {
  bundle: PortableOrgRecordBundle;
  sha256: string;
  exportedAt: string;
  tableCounts: Record<string, number>;
  totalRows: number;
  tablesExported: number;
  signedUrl: string | null;
}

export type OrgExportApiResult =
  { data: ExportOrganizationRecordResult; error: null } | { data: null; error: Error };

const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value !== null && typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(src).sort()) {
      const entry = src[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeValue(entry);
      }
    }
    return sorted;
  }
  return value;
}

export function serializeDeterministicJson(value: unknown): string {
  return JSON.stringify(canonicalizeValue(value), null, 2);
}

async function computeWebCryptoSha256(text: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') return null;
  const bytes = new TextEncoder().encode(text);
  const digest = await subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readString(raw: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const val = raw[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  return null;
}

function readNumber(raw: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const val = raw[key];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  }
  return null;
}

function extractTableCounts(
  raw: Record<string, unknown>,
  tablesExported: number,
  totalRows: number,
): Record<string, number> {
  const explicit = raw.tableCounts;
  if (explicit && typeof explicit === 'object' && !Array.isArray(explicit)) {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(explicit as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out[k] = v;
      }
    }
    if (Object.keys(out).length > 0) return out;
  }

  const tables = raw.tables;
  if (Array.isArray(tables)) {
    const byDomain: Record<string, number> = {};
    for (const item of tables) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Record<string, unknown>;
      const key =
        (typeof entry.domain === 'string' && entry.domain.trim()) ||
        (typeof entry.table === 'string' && entry.table.trim()) ||
        '';
      const count = typeof entry.rowCount === 'number' && entry.rowCount >= 0 ? entry.rowCount : 0;
      if (key) byDomain[key] = (byDomain[key] ?? 0) + count;
    }
    if (Object.keys(byDomain).length > 0) {
      return Object.fromEntries(Object.entries(byDomain).sort(([a], [b]) => a.localeCompare(b)));
    }
  } else if (tables && typeof tables === 'object') {
    const byTable: Record<string, number> = {};
    for (const [k, v] of Object.entries(tables as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      if (Array.isArray(v)) byTable[k] = v.length;
    }
    if (Object.keys(byTable).length > 0) return byTable;
  }

  return {
    tables_exported: tablesExported,
    total_rows: totalRows,
  };
}

function hasAttestedExportPayload(raw: Record<string, unknown>): boolean {
  return Boolean(
    readString(raw, 'id', 'archiveId', 'content_sha256', 'bundleChecksum', 'sha256') ||
    readNumber(raw, 'tablesExported') !== null ||
    (raw.tableCounts && typeof raw.tableCounts === 'object') ||
    (raw.tables && typeof raw.tables === 'object'),
  );
}

/**
 * Export the portable organization record (`RC-03`) via the `org-data-export` Edge function.
 *
 * Fail-closed: any Edge error, missing organization id, empty response, or unverifiable
 * payload returns `{ data: null, error }` and never fabricates an empty export bundle.
 */
export async function exportOrganizationRecord(
  nonprofitId: string,
  options?: ExportOrganizationRecordOptions,
): Promise<OrgExportApiResult> {
  const trimmedId = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!trimmedId) {
    return {
      data: null,
      error: new Error('Organization ID is required to export the portable record.'),
    };
  }

  const format = options?.format ?? 'json';
  let invokeResult: { data?: unknown; error?: unknown } | null | undefined;
  try {
    invokeResult = await api.invoke('org-data-export', {
      action: 'create',
      nonprofitId: trimmedId,
      format,
    });
  } catch (caught) {
    const err = caught instanceof Error ? caught : new Error(String(caught));
    return { data: null, error: err };
  }

  const rawData = invokeResult?.data;
  const invokeError = invokeResult?.error;

  if (invokeError) {
    const err = invokeError instanceof Error ? invokeError : new Error(String(invokeError));
    return { data: null, error: err };
  }

  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    return {
      data: null,
      error: new Error('Organization export returned an empty or invalid response.'),
    };
  }

  const raw = rawData as Record<string, unknown>;
  const serverError = readString(raw, 'error');
  if (serverError) {
    return { data: null, error: new Error(serverError) };
  }

  if (!hasAttestedExportPayload(raw)) {
    return {
      data: null,
      error: new Error('Organization export response was incomplete; refusing partial export.'),
    };
  }

  const exportedAt = readString(raw, 'exportedAt', 'created_at') ?? new Date().toISOString();
  const tablesExported = readNumber(raw, 'tablesExported') ?? 0;
  const totalRowsFromServer = readNumber(raw, 'totalRows');
  const tableCounts = extractTableCounts(raw, tablesExported, totalRowsFromServer ?? 0);
  const derivedTotalRows =
    totalRowsFromServer ??
    Object.entries(tableCounts)
      .filter(([k]) => k !== 'tables_exported')
      .reduce((sum, [, count]) => sum + count, 0);
  const derivedTablesExported =
    tablesExported > 0
      ? tablesExported
      : Object.keys(tableCounts).filter((k) => k !== 'tables_exported' && k !== 'total_rows')
          .length;

  const archiveSha256 = readString(raw, 'content_sha256', 'sha256');
  const bundleChecksum = readString(raw, 'bundleChecksum');
  const signedUrl = readString(raw, 'signedUrl');
  const records =
    raw.records && typeof raw.records === 'object' && !Array.isArray(raw.records)
      ? (canonicalizeValue(raw.records) as Record<string, unknown>)
      : undefined;

  const rawBundle: PortableOrgRecordBundle = {
    schemaVersion: 2,
    nonprofitId: trimmedId,
    exportedAt,
    archiveId: readString(raw, 'id', 'archiveId'),
    manifestVersion: readNumber(raw, 'manifest_version', 'manifestVersion') ?? 2,
    tablesExported: derivedTablesExported,
    totalRows: derivedTotalRows,
    tableCounts,
    archiveSha256,
    bundleChecksum,
    signedUrl,
    storagePath: readString(raw, 'storage_path', 'storagePath'),
    bytes: readNumber(raw, 'bytes'),
    retentionDays: readNumber(raw, 'retentionDays'),
    ...(records ? { records } : {}),
  };

  const canonicalBundle = canonicalizeValue(rawBundle) as PortableOrgRecordBundle;
  const serialized = JSON.stringify(canonicalBundle, null, 2);
  const computedSha256 = await computeWebCryptoSha256(serialized);
  const fallbackSha256 = [archiveSha256, bundleChecksum].find(
    (candidate): candidate is string =>
      typeof candidate === 'string' && SHA256_HEX_RE.test(candidate),
  );
  const sha256 = computedSha256 ?? fallbackSha256?.toLowerCase() ?? null;

  if (!sha256) {
    return {
      data: null,
      error: new Error('Could not compute or verify SHA-256 integrity digest for export.'),
    };
  }

  return {
    data: {
      bundle: canonicalBundle,
      sha256,
      exportedAt,
      tableCounts,
      totalRows: derivedTotalRows,
      tablesExported: derivedTablesExported,
      signedUrl,
    },
    error: null,
  };
}

export const orgDocumentsApi = {
  exportOrganizationRecord,
};
