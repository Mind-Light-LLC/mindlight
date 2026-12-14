/**
 * Extracted HTML table -> Canonical Postgres fan-out for Phil browser tasks.
 *
 * Converts `{ caption, headers, rows }[]` returned by MindlightPhilBrowserRunner
 * on `read_page` / `done` into canonical `SourceRow[]`, runs `planIntake` +
 * `runIntake` + `buildCanonicalCommit` against authored profiles
 * (`MEALCONNECT_PICKUPS` -> `organization` + `inventory_flow`,
 * `SUBMITTABLE_SUBMISSIONS` -> `grant`), and commits idempotently with
 * browser job provenance via an injectable writer.
 *
 * Pure planning + dependency-injected persistence. No `any`, no em dashes.
 */

import { buildCanonicalCommit, type CanonicalCommitPayload } from '../canonical/commitIntake.ts';
import {
  ALL_PROFILES,
  FOOD_PROFILES,
  planIntake,
  runIntake,
  selectProfile,
  SUBMITTABLE_PROFILES,
  type CanonicalRecord,
  type ConnectorProfile,
  type SourceRow,
} from '../canonical/mod.ts';
import { isRecord } from './guards.ts';

export interface ExtractedHtmlTable {
  caption?: string | null;
  headers: string[];
  rows: Array<Record<string, unknown> | unknown[]>;
}

export interface BrowserIngestProvenance {
  jobId: string;
  sessionId: string;
  portalKey: string;
  connectorId: string | null;
  observedAt: string;
}

export interface BrowserTableIntakeBatch {
  matchedTables: number;
  matchedProfiles: string[];
  totalRecords: number;
  countsByObject: Record<string, number>;
  organizations: CanonicalRecord[];
  inventoryFlows: CanonicalRecord[];
  grants: CanonicalRecord[];
  commitPayloads: CanonicalCommitPayload[];
  rejectedCount: number;
}

export interface BrowserTableIngestInput {
  nonprofitId: string;
  portalKey: string;
  connectorId: string | null;
  jobId: string;
  sessionId: string;
  answer: Record<string, unknown> | null;
  observedAt: string;
}

export interface BrowserTableIngestSummary {
  matchedTables: number;
  matchedProfiles: string[];
  recordsCommitted: number;
  countsByObject: Record<string, number>;
  errors: string[];
}

export interface BrowserTableWriter {
  upsertOrganizations(
    nonprofitId: string,
    provider: string,
    records: readonly CanonicalRecord[],
    provenance: BrowserIngestProvenance,
  ): Promise<number>;
  upsertInventoryFlows(
    nonprofitId: string,
    provider: string,
    records: readonly CanonicalRecord[],
    provenance: BrowserIngestProvenance,
  ): Promise<number>;
  upsertGrants(
    nonprofitId: string,
    provider: string,
    records: readonly CanonicalRecord[],
    provenance: BrowserIngestProvenance,
  ): Promise<number>;
}

const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

/** Extract validated HTML tables from a runner `answer` object. */
export function extractTablesFromAnswer(
  answer: Record<string, unknown> | null,
): ExtractedHtmlTable[] {
  if (!answer || !Array.isArray(answer.tables)) return [];
  const out: ExtractedHtmlTable[] = [];
  for (const raw of answer.tables) {
    if (!isRecord(raw)) continue;
    const headers = Array.isArray(raw.headers)
      ? raw.headers.filter((h): h is string => typeof h === 'string').map((h) => h.trim())
      : [];
    const rows = Array.isArray(raw.rows)
      ? raw.rows.filter(
          (r): r is Record<string, unknown> | unknown[] => isRecord(r) || Array.isArray(r),
        )
      : [];
    if (headers.length === 0 && rows.length === 0) continue;
    out.push({ caption: typeof raw.caption === 'string' ? raw.caption : null, headers, rows });
  }
  return out;
}

/** Convert an extracted HTML table into normalized headers and `SourceRow[]`. */
export function normalizeTableToRows(table: ExtractedHtmlTable): {
  headers: string[];
  rows: SourceRow[];
} {
  let headers = table.headers.filter((h) => h.length > 0);
  const rawRows = table.rows;
  let startIdx = 0;

  if (headers.length === 0 && rawRows.length > 0) {
    const first = rawRows[0];
    if (Array.isArray(first)) {
      headers = first.map((cell, i) => str(cell) ?? `col_${i + 1}`);
      startIdx = 1;
    } else if (isRecord(first)) {
      headers = Object.keys(first).filter((k) => k.trim().length > 0);
    }
  }

  const rows: SourceRow[] = [];
  for (let idx = startIdx; idx < rawRows.length; idx += 1) {
    const item = rawRows[idx];
    const row: SourceRow = {};
    if (Array.isArray(item)) {
      for (let i = 0; i < headers.length; i += 1) {
        const cell = item[i];
        row[headers[i]] = cell === undefined || cell === null ? '' : String(cell);
      }
    } else if (isRecord(item)) {
      for (const [k, v] of Object.entries(item)) {
        row[k] = v === undefined || v === null ? '' : String(v);
      }
    }
    if (Object.keys(row).length > 0) rows.push(row);
  }
  return { headers, rows };
}

function candidateProfilesFor(portalKey: string): readonly ConnectorProfile[] {
  const key = portalKey.trim().toLowerCase();
  if (key === 'mealconnect') {
    return [...FOOD_PROFILES, ...ALL_PROFILES.filter((p) => !FOOD_PROFILES.includes(p))];
  }
  if (key === 'submittable') {
    return [
      ...SUBMITTABLE_PROFILES,
      ...ALL_PROFILES.filter((p) => !SUBMITTABLE_PROFILES.includes(p)),
    ];
  }
  return ALL_PROFILES;
}

/** Pure canonical intake over extracted HTML tables. Never performs I/O. */
export function planAndRunTableIntake(
  tables: readonly ExtractedHtmlTable[],
  portalKey: string,
): BrowserTableIntakeBatch {
  const candidates = candidateProfilesFor(portalKey);
  const organizations: CanonicalRecord[] = [];
  const inventoryFlows: CanonicalRecord[] = [];
  const grants: CanonicalRecord[] = [];
  const commitPayloads: CanonicalCommitPayload[] = [];
  const countsByObject: Record<string, number> = {};
  const matchedProfiles = new Set<string>();
  let matchedTables = 0;
  let totalRecords = 0;
  let rejectedCount = 0;

  for (const table of tables) {
    const { headers, rows } = normalizeTableToRows(table);
    if (headers.length === 0 || rows.length === 0) continue;
    const profile = selectProfile(candidates, headers);
    if (!profile) continue;

    const plan = planIntake(headers, [profile]);
    const intake = runIntake(rows, plan, profile, portalKey);
    rejectedCount += intake.rejected.length;
    if (intake.records.length === 0) continue;

    matchedTables += 1;
    matchedProfiles.add(`${profile.connector}:${profile.exportName}`);
    totalRecords += intake.records.length;

    for (const rec of intake.records) {
      countsByObject[rec.object] = (countsByObject[rec.object] ?? 0) + 1;
      if (rec.object === 'organization') organizations.push(rec);
      else if (rec.object === 'inventory_flow') inventoryFlows.push(rec);
      else if (rec.object === 'grant') grants.push(rec);
    }

    const committed = buildCanonicalCommit({ provider: portalKey, headers, rows, profile });
    commitPayloads.push(...committed.payloads);
  }

  return {
    matchedTables,
    matchedProfiles: [...matchedProfiles],
    totalRecords,
    countsByObject,
    organizations,
    inventoryFlows,
    grants,
    commitPayloads,
    rejectedCount,
  };
}

/**
 * Run canonical intake on extracted HTML tables from a browser run and commit
 * matching records via `writer`. Never throws on unmatched tables; per-bucket
 * persistence errors are captured in `errors` so the browser job still settles.
 */
export async function ingestExtractedBrowserTables(
  input: BrowserTableIngestInput,
  writer: BrowserTableWriter,
): Promise<BrowserTableIngestSummary> {
  const tables = extractTablesFromAnswer(input.answer);
  if (tables.length === 0) {
    return {
      matchedTables: 0,
      matchedProfiles: [],
      recordsCommitted: 0,
      countsByObject: {},
      errors: [],
    };
  }
  const batch = planAndRunTableIntake(tables, input.portalKey);
  if (batch.totalRecords === 0) {
    return {
      matchedTables: 0,
      matchedProfiles: [],
      recordsCommitted: 0,
      countsByObject: {},
      errors: [],
    };
  }

  const provenance: BrowserIngestProvenance = {
    jobId: input.jobId,
    sessionId: input.sessionId,
    portalKey: input.portalKey,
    connectorId: input.connectorId,
    observedAt: input.observedAt,
  };
  let recordsCommitted = 0;
  const errors: string[] = [];

  const buckets: Array<[string, () => Promise<number>]> = [
    [
      'organization',
      () =>
        writer.upsertOrganizations(
          input.nonprofitId,
          input.portalKey,
          batch.organizations,
          provenance,
        ),
    ],
    [
      'inventory_flow',
      () =>
        writer.upsertInventoryFlows(
          input.nonprofitId,
          input.portalKey,
          batch.inventoryFlows,
          provenance,
        ),
    ],
    [
      'grant',
      () => writer.upsertGrants(input.nonprofitId, input.portalKey, batch.grants, provenance),
    ],
  ];

  for (const [label, runBucket] of buckets) {
    try {
      recordsCommitted += await runBucket();
    } catch (err) {
      errors.push(`${label}: ${err instanceof Error ? err.message : 'write failed'}`);
    }
  }

  return {
    matchedTables: batch.matchedTables,
    matchedProfiles: batch.matchedProfiles,
    recordsCommitted,
    countsByObject: batch.countsByObject,
    errors,
  };
}
