import api from '@api/client';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { managePrograms } from './nonprofits';
import { broadcastDashboardEntityCreated, withCurrentUserAsCreator } from './entityCreation';

function mp(payload: Record<string, unknown>) {
  return managePrograms(payload as Parameters<typeof managePrograms>[0]);
}

/**
 * Caller scope for program reads (`G06`).
 * Volunteer (`tier 5`) and intern (`tier 6`) seats read only their `assignedProgramIds`
 * via a server-side `.in('id', assignedProgramIds)` predicate, and short-circuit to `[]`
 * without querying the organization's full program table when `assignedProgramIds` is empty.
 */
export interface ProgramQueryScope {
  role?: string | null;
  tier?: number;
  ownProgramOnly?: boolean;
  assignedProgramIds?: readonly string[];
}

export type ResolvedProgramScope =
  | { mode: 'all_org_programs' }
  | { mode: 'own_programs'; assignedProgramIds: string[] }
  | { mode: 'denied' };

const OPERATOR_ROLE_TIERS: Readonly<Record<string, number>> = {
  platform_admin: 0,
  case_manager: 4,
  program_coordinator: 4,
  coordinator: 4,
  field_worker: 4,
};

const PROGRAM_SELECT_COLUMNS =
  'id, nonprofit_id, name, description, status, budget, beneficiaries_served, created_at, updated_at, campaign_id, category, location, frequency, start_date, cover_image_url, color, staff_count, kpis, assigned_staff, created_by, workspace_config, show_in_public_profile, public_blurb, pillar_id, lead_team_member_id, ' +
  'nonprofits(jurisdiction_code, country)';

interface ProgramListQueryBuilder {
  select: (columns: string) => ProgramListQueryBuilder;
  eq: (column: string, value: string) => ProgramListQueryBuilder;
  in: (column: string, values: readonly string[]) => ProgramListQueryBuilder;
  order: (column: string, options: { ascending: boolean }) => ProgramListQueryBuilder;
  limit: (count: number) => ProgramListQueryBuilder;
}

export function resolveProgramQueryScope(scope?: ProgramQueryScope): ResolvedProgramScope {
  if (!scope) return { mode: 'all_org_programs' };

  const assignedProgramIds = [
    ...new Set(
      (scope.assignedProgramIds ?? [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];

  let tier: number | undefined = scope.tier;
  if (scope.role !== undefined) {
    const roleKey = (scope.role ?? '').trim().toLowerCase();
    if (!roleKey) return { mode: 'denied' };
    const resolved = OPERATOR_ROLE_TIERS[roleKey] ?? getTeamRoleTier(roleKey);
    if (resolved < 0 || resolved > 6) return { mode: 'denied' };
    tier = resolved;
  } else if (tier !== undefined) {
    if (!Number.isInteger(tier) || tier < 0 || tier > 6) return { mode: 'denied' };
  }

  if (scope.ownProgramOnly === true || tier === 5 || tier === 6) {
    return { mode: 'own_programs', assignedProgramIds };
  }

  if (tier === undefined && scope.assignedProgramIds !== undefined) {
    return { mode: 'own_programs', assignedProgramIds };
  }

  return { mode: 'all_org_programs' };
}

/** People with an active enrollment right now. Counts and program ids only, never names. */
export interface PeopleActiveNow {
  /** Distinct people across every program: a person in two programs counts once. */
  total: number;
  /** Active people per program id. A program left out has nobody active. */
  byProgram: Readonly<Record<string, number>>;
}

/** `not_available` means the database change behind the count is not applied yet. */
export type PeopleActiveNowErrorCode =
  'not_available' | 'forbidden' | 'invalid_input' | 'unexpected_shape' | 'database';

export interface PeopleActiveNowResult {
  data: PeopleActiveNow | null;
  error: { code: PeopleActiveNowErrorCode; message: string } | null;
}

/** PostgREST and Postgres codes for a function the database does not have yet. */
const FUNCTION_MISSING = new Set(['PGRST202', '42883']);

function countFailure(code: PeopleActiveNowErrorCode, message: string): PeopleActiveNowResult {
  return { data: null, error: { code, message } };
}

function failureFrom(error: unknown): PeopleActiveNowResult {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  if (FUNCTION_MISSING.has(code)) {
    return countFailure('not_available', 'People enrolled right now is not available yet.');
  }
  if (code === '42501') {
    return countFailure('forbidden', 'Only a member of this organization can see this count.');
  }
  return countFailure('database', 'People enrolled right now could not be loaded.');
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** One total row (program_id null), then one row per program. Anything else is refused. */
function toPeopleActiveNow(rows: unknown): PeopleActiveNow | null {
  if (!Array.isArray(rows)) return null;
  let total: number | null = null;
  const byProgram = new Map<string, number>();
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) return null;
    const { program_id: programId, active_people: activePeople } = row as Record<string, unknown>;
    if (!isCount(activePeople)) return null;
    if (programId === null && total === null) total = activePeople;
    else if (typeof programId === 'string' && programId && !byProgram.has(programId)) {
      byProgram.set(programId, activePeople);
    } else return null;
  }
  return total === null ? null : { total, byProgram: Object.fromEntries(byProgram) };
}

/**
 * People with an active enrollment right now, from public.people_active_now_count
 * (migration 20261110080044). Not people_served, which counts a 30-day window.
 * Restricted people are counted; a number is not a disclosure.
 */
async function peopleActiveNow(
  nonprofitId: string,
  scope?: ProgramQueryScope,
): Promise<PeopleActiveNowResult> {
  if (typeof nonprofitId !== 'string' || !nonprofitId.trim()) {
    return countFailure('invalid_input', 'A nonprofit is required.');
  }
  const resolved = resolveProgramQueryScope(scope);
  if (resolved.mode === 'denied') {
    return countFailure('forbidden', 'Only a member of this organization can see this count.');
  }
  if (resolved.mode === 'own_programs' && resolved.assignedProgramIds.length === 0) {
    return { data: { total: 0, byProgram: {} }, error: null };
  }

  const res = await api.rpc('people_active_now_count', { p_nonprofit_id: nonprofitId });
  if (res.error) return failureFrom(res.error);
  const data = toPeopleActiveNow(res.data);
  if (!data) {
    return countFailure('unexpected_shape', 'People enrolled came back in an unexpected shape.');
  }
  if (resolved.mode === 'own_programs') {
    const scopedEntries = resolved.assignedProgramIds
      .filter((id) => Object.prototype.hasOwnProperty.call(data.byProgram, id))
      .map((id): [string, number] => [id, data.byProgram[id]]);
    const scopedSum = scopedEntries.reduce((sum, [, count]) => sum + count, 0);
    return {
      data: {
        total: Math.min(data.total, scopedSum),
        byProgram: Object.fromEntries(scopedEntries),
      },
      error: null,
    };
  }
  return { data, error: null };
}

export const programsApi = {
  /**
   * Direct PostgREST read. When `scope` identifies a volunteer/intern seat (or
   * `ownProgramOnly: true`), narrows the server query with `.in('id', assignedProgramIds)`
   * and returns `[]` without querying all org programs when `assignedProgramIds` is empty.
   */
  list: async (nonprofitId: string, scope?: ProgramQueryScope) => {
    if (typeof nonprofitId !== 'string' || !nonprofitId.trim()) {
      return { data: { programs: [] }, error: null };
    }
    const resolved = resolveProgramQueryScope(scope);
    if (resolved.mode === 'denied') {
      return { data: { programs: [] }, error: null };
    }
    if (resolved.mode === 'own_programs' && resolved.assignedProgramIds.length === 0) {
      return { data: { programs: [] }, error: null };
    }

    const res = await api.query('nonprofit_programs', (rawQuery: ProgramListQueryBuilder) => {
      let query = rawQuery.select(PROGRAM_SELECT_COLUMNS).eq('nonprofit_id', nonprofitId);
      if (resolved.mode === 'own_programs') {
        query = query.in('id', resolved.assignedProgramIds);
      }
      return query.order('created_at', { ascending: false }).limit(500);
    });
    return { data: { programs: res.data ?? [] }, error: res.error ?? null };
  },

  create: async (nonprofitId: string, data: Record<string, unknown>) => {
    const payload = await withCurrentUserAsCreator(data);
    const result = await managePrograms({
      programAction: 'create',
      nonprofitId,
      data: payload,
    });

    if (result?.data?.program) {
      broadcastDashboardEntityCreated({
        entityType: 'program',
        nonprofitId,
        record: result.data.program,
      });
    }

    return result;
  },

  update: (nonprofitId: string, programId: string, data: Record<string, unknown>) =>
    managePrograms({
      programAction: 'update',
      nonprofitId,
      programId,
      data,
    }),

  delete: (nonprofitId: string, programId: string) =>
    managePrograms({
      programAction: 'delete',
      nonprofitId,
      programId,
    }),

  /**
   * Derive a program model draft from an export's headers and sampled values
   * (or from connector names alone). Pure on the edge side; the caller shows
   * the returned draft for review and saves only what a person confirms.
   */
  deriveModel: (params: {
    nonprofitId: string;
    headers: string[];
    connectors?: string[];
    sampleValues?: Record<string, string[]>;
  }) => mp({ programAction: 'derive-model', ...params }),

  getSpine: (nonprofitId: string, programId: string) =>
    mp({ programAction: 'get-spine', nonprofitId, programId }),

  updateSpine: (nonprofitId: string, programId: string, data: Record<string, unknown>) =>
    mp({ programAction: 'update-spine', nonprofitId, programId, data }),

  listArtifacts: (nonprofitId: string, programId: string) =>
    mp({ programAction: 'list-artifacts', nonprofitId, programId }),

  createArtifact: (nonprofitId: string, programId: string, data: Record<string, unknown>) =>
    mp({ programAction: 'create-artifact', nonprofitId, programId, data }),

  updateArtifact: (nonprofitId: string, artifactId: string, data: Record<string, unknown>) =>
    mp({ programAction: 'update-artifact', nonprofitId, data: { id: artifactId, ...data } }),

  addArtifactComment: (
    nonprofitId: string,
    artifactId: string,
    body: string,
    authorId?: string | null,
  ) =>
    mp({
      programAction: 'add-comment',
      nonprofitId,
      data: { artifact_id: artifactId, body, author_id: authorId ?? null },
    }),

  listArtifactComments: (nonprofitId: string, artifactId: string) =>
    mp({ programAction: 'list-comments', nonprofitId, data: { artifact_id: artifactId } }),

  // Case management spine: people, program_enrollments, service_events.
  listPeople: (
    nonprofitId: string,
    params: { search?: string; programId?: string; status?: string } = {},
  ) => mp({ programAction: 'list_people', nonprofitId, ...params }),

  enrollPerson: (
    nonprofitId: string,
    data: {
      personId: string;
      programId: string;
      status?: string;
      stage?: string | null;
      referredFromEnrollmentId?: string | null;
      ownerProfileId?: string | null;
      intake?: Record<string, unknown>;
      notes?: string | null;
    },
  ) => mp({ programAction: 'enroll_person', nonprofitId, programId: data.programId, data }),

  recordService: (
    nonprofitId: string,
    data: {
      enrollmentId: string;
      serviceId: string;
      quantity?: number;
      occurredAt?: string;
      data?: Record<string, unknown>;
    },
  ) => mp({ programAction: 'record_service', nonprofitId, data }),

  peopleServed: (
    nonprofitId: string,
    params: { from?: string; to?: string; programId?: string } = {},
  ) => mp({ programAction: 'people_served', nonprofitId, ...params }),

  peopleActiveNow,
};

export * from './mealconnectInventory';
