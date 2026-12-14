/**
 * The compliance engine's inputs, read for ONE organization on the Edge.
 *
 * This is the server half of what `useCompliancePosture` reads in the browser
 * (CA-004 in COMPLIANCE_AUTOMATION_BUILD_PLAN.md), limited to what Phil needs
 * to run the engine in a turn: the organization row, the board, the payroll
 * facts that decide independence, the funds, the awards, their allocations and
 * the Part VI policy answers. Same tables, same coercions, so the Compliance
 * tab and Phil reach the same verdict on the same records.
 *
 * The IRS record too (CMP-1, CMP-3). The organization's newest
 * `nonprofits_bmf_raw` row, joined on `ein_norm`, carries the accounting period
 * and the filing requirement code. `fiscal_year_start_month` alone is the
 * column default on every real row, so without this read the due date is
 * derived from a default and churches are handed a return they do not owe.
 * The browser reaches the same three fields through the
 * `get_nonprofit_irs_filing_facts` RPC and the same `bmfFactsFromPayload`.
 *
 * EVERY SOURCE FAILS ALONE, AND FAILS TO NULL. A read that errors, or that
 * comes back at the row cap (so it may be partial), becomes null for that
 * source only, and null reaches the engine as `unknown`. A truncated board read
 * that happened to drop the only independent director would otherwise produce
 * a confident `unmet`, and a truncated allocation read could produce a false
 * `met`. `unknown` is never a pass.
 *
 * Tenant scope: every query carries an explicit `.eq('nonprofit_id', ...)`
 * (the organization row itself is addressed by `id`), because the handler runs
 * on the service-role client and RLS is not the boundary here.
 *
 * Nothing sensitive leaves this module. `salary` and `email` are read to derive
 * independence and are consumed here; only the engine's own evidence (counts
 * and director names) reaches the payload. Read only. No `any`. No em dashes.
 */

import {
  bmfFactsFromPayload,
  type AllocationRow,
  type BoardMemberRow,
  type FundRow,
  type GrantRow,
  type IrsBmfFacts,
  type PolicyAttestation,
  type PolicyKind,
} from '../../../../../packages/compliance/mod.ts';
import type { SupabaseClient, SupabaseFilterBuilder } from './types.ts';

type Row = Record<string, unknown>;

/** Above this many rows a source is treated as possibly partial, so unknown. */
export const SOURCE_ROW_CAP = 500;

/** The audit action every compliance attestation is written under (web parity). */
export const COMPLIANCE_ATTEST_ACTION = 'compliance.policy.attested';

const POLICY_KINDS: readonly PolicyKind[] = [
  'conflict-of-interest',
  'whistleblower',
  'document-retention',
  'return-review',
  'compensation-review',
];

export type SourceName =
  | 'organization'
  | 'irs'
  | 'board'
  | 'payroll'
  | 'funds'
  | 'grants'
  | 'allocations'
  | 'attestations';

/** What happened to one source, so the payload can say what was not evaluated. */
export type SourceReport = {
  source: SourceName;
  table: string;
  status: 'read' | 'unreadable' | 'possibly_partial';
  rows: number;
};

export type ComplianceSources = {
  organization: Row | null;
  /** The IRS BMF fields, or null when there is no EIN, no BMF row, or no read. */
  irs: IrsBmfFacts | null;
  board: BoardMemberRow[] | null;
  compensatedEmails: string[] | null;
  funds: FundRow[] | null;
  grants: GrantRow[] | null;
  allocations: AllocationRow[] | null;
  attestations: PolicyAttestation[] | null;
  reports: SourceReport[];
};

const str = (row: Row, key: string): string | null => {
  const v = row[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
};

const num = (row: Row, key: string): number | null => {
  const v = row[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const bool = (row: Row, key: string): boolean | null => {
  const v = row[key];
  return typeof v === 'boolean' ? v : null;
};

const strArray = (row: Row, key: string): string[] | null => {
  const v = row[key];
  if (!Array.isArray(v)) return null;
  const items = v.filter((i): i is string => typeof i === 'string' && i.length > 0);
  return items.length > 0 ? items : null;
};

type Read = { rows: Row[] | null; report: SourceReport };

/** Runs one bounded read and classifies it. Never throws. */
async function readSource(
  source: SourceName,
  table: string,
  run: () => SupabaseFilterBuilder,
  cap: number,
): Promise<Read> {
  try {
    const { data, error } = await run();
    if (error || !Array.isArray(data)) {
      return { rows: null, report: { source, table, status: 'unreadable', rows: 0 } };
    }
    const rows = data as Row[];
    if (rows.length >= cap) {
      return {
        rows: null,
        report: { source, table, status: 'possibly_partial', rows: rows.length },
      };
    }
    return { rows, report: { source, table, status: 'read', rows: rows.length } };
  } catch {
    return { rows: null, report: { source, table, status: 'unreadable', rows: 0 } };
  }
}

const toBoard = (rows: Row[]): BoardMemberRow[] =>
  rows.map((row, i) => ({
    id: str(row, 'id') ?? `board-${i}`,
    name: str(row, 'name') ?? 'Unnamed member',
    role: str(row, 'role') ?? 'Director',
    is_active: bool(row, 'is_active'),
    start_date: str(row, 'start_date'),
    end_date: str(row, 'end_date'),
    email: str(row, 'email'),
  }));

/** Null when nobody has a salary recorded: independence is then unmeasurable. */
function toCompensatedEmails(rows: Row[]): string[] | null {
  const paid = rows.filter((row) => (num(row, 'salary') ?? 0) > 0);
  if (paid.length === 0) return null;
  return paid.map((row) => str(row, 'invite_email')).filter((e): e is string => Boolean(e));
}

const toFunds = (rows: Row[]): FundRow[] =>
  rows.map((row, i) => ({
    id: str(row, 'id') ?? `fund-${i}`,
    name: str(row, 'name') ?? 'Unnamed fund',
    balance: num(row, 'balance') ?? 0,
    restriction_type: str(row, 'restriction_type'),
    net_asset_class: str(row, 'net_asset_class'),
    is_board_designated: bool(row, 'is_board_designated') === true,
    expires_at: str(row, 'expires_at'),
    status: str(row, 'status') ?? 'active',
  }));

const toGrants = (rows: Row[]): GrantRow[] =>
  rows.map((row, i) => ({
    id: str(row, 'id') ?? `grant-${i}`,
    funder_name: str(row, 'funder_name') ?? 'Unnamed funder',
    grant_name: str(row, 'grant_name') ?? str(row, 'title'),
    amount_requested: num(row, 'amount_requested'),
    allowed_cost_categories: strArray(row, 'allowed_cost_categories'),
    project_period_start: str(row, 'project_period_start'),
    project_period_end: str(row, 'project_period_end'),
  }));

const toAllocations = (rows: Row[]): AllocationRow[] =>
  rows.map((row, i) => ({
    id: str(row, 'id') ?? `allocation-${i}`,
    grant_id: str(row, 'grant_id') ?? '',
    allocated_amount: num(row, 'allocated_amount') ?? 0,
    cost_category: str(row, 'cost_category'),
    cost_categories: strArray(row, 'cost_categories'),
    time_window_start: str(row, 'time_window_start'),
    time_window_end: str(row, 'time_window_end'),
    status: str(row, 'status') ?? 'proposed',
    evidence: row.evidence,
    restriction_basis: str(row, 'restriction_basis'),
  }));

/** The latest answer per policy; an unknown policy name is skipped, never coerced. */
function toAttestations(rows: Row[]): PolicyAttestation[] {
  const latest = new Map<PolicyKind, PolicyAttestation>();
  for (const row of rows) {
    const meta = (row.metadata ?? {}) as Row;
    const policy = meta.policy;
    if (typeof policy !== 'string' || !POLICY_KINDS.includes(policy as PolicyKind)) continue;
    const kind = policy as PolicyKind;
    if (latest.has(kind)) continue; // rows arrive newest first
    latest.set(kind, {
      policy: kind,
      attestedBy: str(meta, 'attestedByName') ?? 'A teammate',
      attestedAt: str(row, 'created_at') ?? '',
      documentUrl: str(meta, 'documentUrl'),
    });
  }
  return [...latest.values()];
}

/** A real EIN only: 255 real rows carry `ein_norm = ''`, which must not join. */
const EIN_NORM = /^\d{9}$/;

/**
 * The newest BMF row for the organization's EIN. Addressed by `ein_norm`, which
 * comes from this tenant's own row, so it cannot reach another organization's
 * record. No EIN means no read and no report: absence of an EIN is not a
 * failed source. A failed read is reported and reaches the engine as null,
 * which falls back to the workspace setting and says so in the evidence.
 */
async function readIrsRecord(
  db: SupabaseClient,
  orgRow: Row | null,
): Promise<{ facts: IrsBmfFacts | null; reads: Read[] }> {
  const einNorm = orgRow ? str(orgRow, 'ein_norm') : null;
  if (einNorm === null || !EIN_NORM.test(einNorm)) return { facts: null, reads: [] };
  const read = await readSource(
    'irs',
    'nonprofits_bmf_raw',
    () =>
      db
        .from('nonprofits_bmf_raw')
        .select('ein_norm, snapshot_date, payload')
        .eq('ein_norm', einNorm)
        .order('snapshot_date', { ascending: false })
        .limit(1),
    2,
  );
  const row = read.rows?.find((r) => r.ein_norm === einNorm) ?? null;
  return { facts: row ? bmfFactsFromPayload(row.payload) : null, reads: [read] };
}

/** Reads every source for one organization, each independently. */
export async function readComplianceSources(
  db: SupabaseClient,
  nonprofitId: string,
): Promise<ComplianceSources> {
  const [org, board, team, funds, grants, allocations, audit] = await Promise.all([
    readSource(
      'organization',
      'nonprofits',
      () =>
        db
          .from('nonprofits')
          .select('id, ein_norm, fiscal_year_start_month, tax_form_990_url')
          .eq('id', nonprofitId)
          .limit(1),
      2,
    ),
    readSource(
      'board',
      'nonprofit_board',
      () =>
        db
          .from('nonprofit_board')
          .select('id, name, role, is_active, start_date, end_date, email')
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: true })
          .limit(SOURCE_ROW_CAP),
      SOURCE_ROW_CAP,
    ),
    readSource(
      'payroll',
      'nonprofit_team',
      () =>
        db
          .from('nonprofit_team')
          .select('invite_email, salary')
          .eq('nonprofit_id', nonprofitId)
          .limit(SOURCE_ROW_CAP),
      SOURCE_ROW_CAP,
    ),
    readSource(
      'funds',
      'nonprofit_funds',
      () =>
        db
          .from('nonprofit_funds')
          .select(
            'id, name, balance, restriction_type, net_asset_class, is_board_designated, expires_at, status',
          )
          .eq('nonprofit_id', nonprofitId)
          .limit(SOURCE_ROW_CAP),
      SOURCE_ROW_CAP,
    ),
    readSource(
      'grants',
      'nonprofit_grants',
      () =>
        db
          .from('nonprofit_grants')
          .select(
            'id, funder_name, grant_name, title, amount_requested, allowed_cost_categories, project_period_start, project_period_end',
          )
          .eq('nonprofit_id', nonprofitId)
          .limit(SOURCE_ROW_CAP),
      SOURCE_ROW_CAP,
    ),
    readSource(
      'allocations',
      'grant_allocations',
      () =>
        db
          .from('grant_allocations')
          .select(
            'id, grant_id, allocated_amount, cost_category, cost_categories, time_window_start, time_window_end, status, evidence, restriction_basis',
          )
          .eq('nonprofit_id', nonprofitId)
          .limit(SOURCE_ROW_CAP),
      SOURCE_ROW_CAP,
    ),
    readSource(
      'attestations',
      'audit_logs',
      () =>
        db
          .from('audit_logs')
          .select('created_at, metadata')
          .eq('nonprofit_id', nonprofitId)
          .eq('action', COMPLIANCE_ATTEST_ACTION)
          .order('created_at', { ascending: false })
          .limit(SOURCE_ROW_CAP),
      SOURCE_ROW_CAP,
    ),
  ]);

  // The organization row must be exactly this tenant's, or it is not used.
  const orgRow = org.rows?.find((row) => row.id === nonprofitId) ?? null;
  const irs = await readIrsRecord(db, orgRow);

  return {
    organization: orgRow,
    irs: irs.facts,
    board: board.rows ? toBoard(board.rows) : null,
    compensatedEmails: team.rows ? toCompensatedEmails(team.rows) : null,
    funds: funds.rows ? toFunds(funds.rows) : null,
    grants: grants.rows ? toGrants(grants.rows) : null,
    allocations: allocations.rows ? toAllocations(allocations.rows) : null,
    attestations: audit.rows ? toAttestations(audit.rows) : null,
    reports: [org, ...irs.reads, board, team, funds, grants, allocations, audit].map(
      (r) => r.report,
    ),
  };
}
