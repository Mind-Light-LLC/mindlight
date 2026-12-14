import api from '@api/client';
import type { Database } from '@/types/supabase';

/**
 * Phil turn-time structured reads (Wave 0 foundation).
 *
 * Typed, read-only, nonprofit_id-scoped query functions over the existing
 * structured records (programs, workspace grants, donations) plus the program
 * and org rollups the World Model snapshot defines. Read-only: no writes, no
 * mutations, no service-role usage. Queries run under the caller's user context
 * and respect RLS.
 *
 * Result shapes mirror the World Model contracts in
 * supabase/functions/_shared/world-model/domain/ (Program, ProgramFinancialRollup,
 * OrgRollup). The duplication is intentional: Edge (Deno) types cannot be
 * imported into src/ (different runtime, per the supabase and edge-function rules).
 * Field-level row types are grounded in src/types/supabase.ts.
 *
 * PII guard: donations are returned as aggregates only. This module NEVER selects
 * or returns donor_email, donor_name, donor_id, profile_id, stripe ids, crm/lgl/
 * salesforce ids, or any free-text donor field. See DONATION_SUMMARY_COLUMNS.
 */

// ── Row types grounded in the generated Database schema ─────────────────────

type ProgramRow = Database['public']['Tables']['nonprofit_programs']['Row'];
type DonationRow = Database['public']['Tables']['donations']['Row'];

// ── Result envelope (mirrors api.query's swallowed-error shape) ──────────────

/**
 * Standard read envelope. Errors are swallowed into the `error` field rather
 * than thrown (api.query never throws), so callers branch on `error`, not a catch.
 */
export type StructuredQueryResult<T> = {
  data: T | null;
  error: Error | null;
};

// ── src/-local mirrors of the World Model domain shapes ─────────────────────

/** Mirror of world-model `Program` (donation-relevant subset). */
export type StructuredProgram = {
  id: string;
  nonprofitId: string;
  name: string;
  status: string | null;
  budget: number | null;
  focusArea: string | null;
  startDate: string | null;
  beneficiariesServed: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

/** Mirror of world-model `WorkspaceGrantSummary` (workspace grant pipeline row). */
export type StructuredGrant = {
  id: string;
  nonprofitId: string | null;
  title: string | null;
  grantName: string | null;
  funderName: string;
  status: string | null;
  amountRequested: number | null;
  deadline: string | null;
  focusArea: string | null;
};

/** Per-program donation breakdown (keyed by program_id). */
export type DonationsByProgram = {
  programId: string;
  completedCount: number;
  completedSum: number;
};

/**
 * Aggregate donations shape. No per-donation rows and no donor identity fields
 * are ever returned. Sums are not blindly added across currencies: when more
 * than one reporting currency appears, `mixedCurrency` is set and consumers
 * should treat `completedSum` / `last90dSum` as approximate.
 */
export type DonationsSummary = {
  totalCount: number;
  completedCount: number;
  completedSum: number;
  last90dCount: number;
  last90dSum: number;
  mixedCurrency: boolean;
  currencies: string[];
  byProgram: DonationsByProgram[];
};

/**
 * Mirror of world-model `ProgramFinancialRollup` (derived, not stored).
 * Donation-derived fields are populated now. Grant-derived fields stay zeroed
 * until `nonprofit_grants` gains a `program_id` FK (parallel grants-program-fk
 * slug); see TODO(grants-program-fk) below.
 */
export type StructuredProgramRollup = {
  programId: string;
  grantApplicationsOpen: number;
  grantApplicationsAwarded: number;
  amountRequestedOpenSum: number;
  amountAwardedSum: number;
  linkedCampaigns: number;
  donationsCompletedCount: number;
  donationsCompletedSum: number;
  upcomingEvents60d: number;
  teamAssignmentsActive: number;
};

/** Mirror of world-model `OrgRollup` (derived, not stored). */
export type StructuredOrgRollup = {
  activePrograms: number;
  openGrantApplications: number;
  awardedGrantApplications: number;
  donations90dCount: number;
  donations90dSum: number;
  upcomingEvents30d: number;
  mixedCurrency: boolean;
};

// ── PII guard: the ONLY columns this module ever selects from donations ──────

/**
 * Non-PII, numeric and dimensional donation columns. This list is asserted by
 * the colocated test to contain none of the donor-identifying fields. NEVER add
 * a donor name, email, payment id, or free-text field here, and NEVER `select('*')`.
 */
export const DONATION_SUMMARY_COLUMNS =
  'amount, currency, status, received_date, created_at, program_id, is_recurring' as const;

const PROGRAM_COLUMNS =
  'id, nonprofit_id, name, status, budget, category, start_date, beneficiaries_served, created_at, updated_at';

/**
 * Applications plus the linked opportunity, which is where the funder, title,
 * and deadline live. Mirrors grantsApi.listApplicationsEnriched so both reads
 * of a nonprofit's grant work resolve the same join.
 */
const GRANT_COLUMNS =
  'id, nonprofit_id, status, amount_requested, grant_opportunity:grant_opportunities(title, funder_name, deadline)';

// ── Status token sets (grounded in the world-model domain + crossPillarSnapshot) ──

/** Donation status counted as money-in. donations.status is free text. */
const COMPLETED_DONATION_STATUS = 'completed';

/** Workspace grant statuses considered closed; everything else open. Matches CLOSED_GRANT. */
const CLOSED_GRANT_STATUSES = new Set(['awarded', 'declined', 'dismissed']);

/** Workspace grant status counted as awarded. */
const AWARDED_GRANT_STATUS = 'awarded';

/** Program status treated as inactive when rolling up active programs. */
const ARCHIVED_PROGRAM_STATUS = 'archived';

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

// Loose shape of the PostgREST builder `api.query` hands to its callback.
// Mirrors the typed shim in search.ts so we never reach for `any`.
type QueryBuilder = {
  select: (columns: string) => QueryBuilder;
  eq: (column: string, value: unknown) => QueryBuilder;
  order: (column: string, options: { ascending: boolean }) => QueryBuilder;
};

// ── Coercion helpers (deliberate null handling) ──────────────────────────────

const toNumber = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};

const toTrimmed = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const isCompleted = (status: string | null): boolean =>
  (status ?? '').trim().toLowerCase() === COMPLETED_DONATION_STATUS;

const isAwardedGrant = (status: string | null): boolean =>
  (status ?? '').trim().toLowerCase() === AWARDED_GRANT_STATUS;

const isOpenGrant = (status: string | null): boolean => {
  const token = (status ?? '').trim().toLowerCase();
  return token !== '' && !CLOSED_GRANT_STATUSES.has(token);
};

// ── Public read functions ─────────────────────────────────────────────────

/** Programs for one nonprofit, scoped by nonprofit_id. */
export async function queryPrograms(
  nonprofitId: string,
): Promise<StructuredQueryResult<StructuredProgram[]>> {
  const { data, error } = await api.query('nonprofit_programs', (q: QueryBuilder) =>
    q
      .select(PROGRAM_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .order('updated_at', { ascending: false }),
  );
  if (error) return { data: null, error };
  const rows = (data ?? []) as Pick<
    ProgramRow,
    | 'id'
    | 'nonprofit_id'
    | 'name'
    | 'status'
    | 'budget'
    | 'category'
    | 'start_date'
    | 'beneficiaries_served'
    | 'created_at'
    | 'updated_at'
  >[];
  const programs: StructuredProgram[] = rows.map((row) => ({
    id: row.id,
    nonprofitId: row.nonprofit_id,
    name: row.name,
    status: row.status,
    budget: row.budget,
    focusArea: row.category,
    startDate: row.start_date,
    beneficiariesServed: row.beneficiaries_served,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
  return { data: programs, error: null };
}

/** The opportunity fields the application join carries through. */
type GrantOpportunityJoin = {
  title?: string | null;
  funder_name?: string | null;
  deadline?: string | null;
} | null;

type GrantApplicationRow = {
  id: string;
  nonprofit_id: string;
  status: string | null;
  amount_requested: number | null;
  grant_opportunity?: GrantOpportunityJoin | GrantOpportunityJoin[];
};

/** PostgREST returns an embedded to-one as an object, but an array in some shapes. */
function firstOpportunity(
  embedded: GrantOpportunityJoin | GrantOpportunityJoin[] | undefined,
): GrantOpportunityJoin {
  if (Array.isArray(embedded)) return embedded[0] ?? null;
  return embedded ?? null;
}

/**
 * Workspace grants for one nonprofit, scoped by nonprofit_id. No free-text blobs.
 *
 * Reads `nonprofit_grant_applications`, which is where the NOFO intake and the
 * grants workspace actually write. The previous source, `nonprofit_grants`, has
 * never held a single row on production, so every consumer of this function
 * (the Home briefing counts, the trail graph, and Phil's structured record
 * retrieval) saw an empty pipeline for every organisation no matter what they
 * had done.
 *
 * SELECT on the applications table is gated on
 * `user_has_capability(nonprofit_id, 'feature:grant_orchestrator')`, which is
 * satisfied by the capability itself or by a founder / executive_director /
 * owner / admin role. A member below that floor reads zero rows rather than an
 * error, which is RLS behaving correctly, not an empty pipeline.
 */
export async function queryWorkspaceGrants(
  nonprofitId: string,
): Promise<StructuredQueryResult<StructuredGrant[]>> {
  const { data, error } = await api.query('nonprofit_grant_applications', (q: QueryBuilder) =>
    q
      .select(GRANT_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .order('updated_at', { ascending: false }),
  );
  if (error) return { data: null, error };
  const rows = (data ?? []) as GrantApplicationRow[];
  const grants: StructuredGrant[] = rows.map((row) => {
    const opportunity = firstOpportunity(row.grant_opportunity);
    return {
      id: row.id,
      nonprofitId: row.nonprofit_id,
      title: opportunity?.title ?? null,
      // The applications table carries no separate internal name; the linked
      // opportunity title is the only name this record has.
      grantName: opportunity?.title ?? null,
      funderName: opportunity?.funder_name ?? null,
      status: row.status,
      amountRequested: row.amount_requested,
      deadline: opportunity?.deadline ?? null,
      // Focus area lives on neither table. Null rather than invented.
      focusArea: null,
    };
  });
  return { data: grants, error: null };
}

type DonationDim = Pick<
  DonationRow,
  'amount' | 'currency' | 'status' | 'received_date' | 'created_at' | 'program_id' | 'is_recurring'
>;

/** Fetch the non-PII donation columns for one nonprofit. Internal to this module. */
async function fetchDonationDimensions(
  nonprofitId: string,
): Promise<{ rows: DonationDim[]; error: Error | null }> {
  const { data, error } = await api.query(
    'donations',
    (q: QueryBuilder) => q.select(DONATION_SUMMARY_COLUMNS).eq('nonprofit_id', nonprofitId),
    {
      unbounded:
        'Exact org and program revenue rollups over minimal non-PII DONATION_SUMMARY_COLUMNS',
    },
  );
  if (error) return { rows: [], error };
  return { rows: (data ?? []) as DonationDim[], error: null };
}

/** Distinct non-empty currencies present across the rows. */
const collectCurrencies = (rows: DonationDim[]): string[] => {
  const set = new Set<string>();
  for (const row of rows) {
    const currency = toTrimmed(row.currency);
    if (currency) set.add(currency.toUpperCase());
  }
  return [...set].sort();
};

/**
 * Aggregate donations summary for one nonprofit. Returns aggregates only, never
 * per-donor rows. Counts every donation; sums only completed donations. Treats
 * null amounts as 0 and excludes program_id-null donations from `byProgram`.
 */
export async function queryDonationsSummary(
  nonprofitId: string,
): Promise<StructuredQueryResult<DonationsSummary>> {
  const { rows, error } = await fetchDonationDimensions(nonprofitId);
  if (error) return { data: null, error };

  const cutoff = Date.now() - NINETY_DAYS_MS;
  const byProgram = new Map<string, DonationsByProgram>();
  let completedCount = 0;
  let completedSum = 0;
  let last90dCount = 0;
  let last90dSum = 0;

  for (const row of rows) {
    if (!isCompleted(row.status)) continue;
    const amount = toNumber(row.amount);
    completedCount += 1;
    completedSum += amount;

    const receivedAt = toTrimmed(row.received_date) ?? toTrimmed(row.created_at);
    const receivedMs = receivedAt ? Date.parse(receivedAt) : NaN;
    if (Number.isFinite(receivedMs) && receivedMs >= cutoff) {
      last90dCount += 1;
      last90dSum += amount;
    }

    const programId = toTrimmed(row.program_id);
    if (programId) {
      const entry = byProgram.get(programId) ?? {
        programId,
        completedCount: 0,
        completedSum: 0,
      };
      entry.completedCount += 1;
      entry.completedSum += amount;
      byProgram.set(programId, entry);
    }
  }

  const currencies = collectCurrencies(rows);
  return {
    data: {
      totalCount: rows.length,
      completedCount,
      completedSum,
      last90dCount,
      last90dSum,
      mixedCurrency: currencies.length > 1,
      currencies,
      byProgram: [...byProgram.values()],
    },
    error: null,
  };
}

/**
 * Per-program rollup (derived). Donation-derived fields are computed from
 * donations linked via donations.program_id. Grant-derived fields are zeroed:
 * TODO(grants-program-fk): nonprofit_grants has no program_id FK yet, so
 * grant-to-program linkage is unavailable. Populate grantApplicationsOpen/
 * Awarded and the amount sums once the parallel grants-program-fk slug lands.
 */
export async function queryProgramRollups(
  nonprofitId: string,
): Promise<StructuredQueryResult<StructuredProgramRollup[]>> {
  const programsResult = await queryPrograms(nonprofitId);
  if (programsResult.error || !programsResult.data) {
    return { data: null, error: programsResult.error };
  }
  const donationsResult = await queryDonationsSummary(nonprofitId);
  if (donationsResult.error || !donationsResult.data) {
    return { data: null, error: donationsResult.error };
  }

  const donationsByProgram = new Map(
    donationsResult.data.byProgram.map((entry) => [entry.programId, entry]),
  );

  const rollups: StructuredProgramRollup[] = programsResult.data.map((program) => {
    const donations = donationsByProgram.get(program.id);
    return {
      programId: program.id,
      // TODO(grants-program-fk): zeroed until nonprofit_grants.program_id exists.
      grantApplicationsOpen: 0,
      grantApplicationsAwarded: 0,
      amountRequestedOpenSum: 0,
      amountAwardedSum: 0,
      linkedCampaigns: 0,
      donationsCompletedCount: donations?.completedCount ?? 0,
      donationsCompletedSum: donations?.completedSum ?? 0,
      upcomingEvents60d: 0,
      teamAssignmentsActive: 0,
    };
  });

  return { data: rollups, error: null };
}

/**
 * Org-wide rollup (derived). activePrograms and the grant application counts come
 * from the scoped programs and workspace grants; donations come from the donations
 * aggregate. upcomingEvents30d stays zeroed (events table is out of scope here).
 */
export async function queryOrgRollup(
  nonprofitId: string,
): Promise<StructuredQueryResult<StructuredOrgRollup>> {
  const [programsResult, grantsResult, donationsResult] = await Promise.all([
    queryPrograms(nonprofitId),
    queryWorkspaceGrants(nonprofitId),
    queryDonationsSummary(nonprofitId),
  ]);

  const firstError = programsResult.error || grantsResult.error || donationsResult.error;
  if (firstError || !programsResult.data || !grantsResult.data || !donationsResult.data) {
    return { data: null, error: firstError };
  }

  const activePrograms = programsResult.data.filter(
    (program) => (program.status ?? 'active') !== ARCHIVED_PROGRAM_STATUS,
  ).length;

  let openGrantApplications = 0;
  let awardedGrantApplications = 0;
  for (const grant of grantsResult.data) {
    if (isAwardedGrant(grant.status)) awardedGrantApplications += 1;
    else if (isOpenGrant(grant.status)) openGrantApplications += 1;
  }

  return {
    data: {
      activePrograms,
      openGrantApplications,
      awardedGrantApplications,
      donations90dCount: donationsResult.data.last90dCount,
      donations90dSum: donationsResult.data.last90dSum,
      upcomingEvents30d: 0,
      mixedCurrency: donationsResult.data.mixedCurrency,
    },
    error: null,
  };
}
