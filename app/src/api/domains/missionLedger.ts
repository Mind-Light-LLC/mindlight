import type { ApiResponse, ApiListResponse } from '@api/apiClientTypes';
import api from '@api/client';
import type { Database } from '@/types/supabase';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MISSION LEDGER DOMAIN API — Sprint 1.4 (write paths live)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The Mission Ledger is the structured organizational truth that Phil reads
 * from and writes back to. Every nonprofit owns one row per Ledger section
 * (mission, voice profile), plus an N-row collection of pillars and
 * aspirations. Every mutation creates a `mission_ledger_revisions` row via
 * a database trigger; Phil-proposed edits arrive through `phil_suggested_edits`
 * for human approval before they touch the Ledger.
 *
 * Sprint 1.1 landed the schema, Wave 0 shipped the stub signatures, Sprint
 * 1.4 fills in the actual writes. RLS lives in the migration; this module
 * stays inside the `@api` boundary (no `@lib/supabaseClient` calls outside
 * the shared client).
 *
 * Boundary rules (see CLAUDE.md):
 *   - This module is the ONLY place outside the auth/storage helpers that
 *     touches Mission Ledger tables. No deep imports into `@lib/supabaseClient`
 *     from consumers.
 *   - Memory-first: every read is scoped by `nonprofitId`. There are no
 *     global reads across orgs.
 *
 * Spec source: `.build/sprints/1.1.yaml`, `.build/sprints/1.4.yaml`
 * Contract doc: `docs/engineering/MISSION_LEDGER.md`
 */

// ─── Shared primitives ────────────────────────────────────────────────

/** UUID column type — matches Supabase `uuid` columns. */
export type Uuid = string;

/** ISO 8601 timestamp string — matches Supabase `timestamptz` columns. */
export type Timestamp = string;

export type LedgerResult<T> = ApiResponse<T>;
export type LedgerListResult<T> = ApiListResponse<T>;

// ─── Entity types (derived from Supabase types) ──────────────────────

type DbTables = Database['public']['Tables'];

export type Mission = DbTables['nonprofit_mission']['Row'];
export type MissionInsert = DbTables['nonprofit_mission']['Insert'];
export type MissionUpdate = DbTables['nonprofit_mission']['Update'];

export type Pillar = DbTables['nonprofit_pillars']['Row'];
export type PillarInsert = DbTables['nonprofit_pillars']['Insert'];
export type PillarUpdate = DbTables['nonprofit_pillars']['Update'];

export type Aspiration = DbTables['nonprofit_aspirations']['Row'];
export type AspirationInsert = DbTables['nonprofit_aspirations']['Insert'];
export type AspirationUpdate = DbTables['nonprofit_aspirations']['Update'];

export type VoiceProfile = DbTables['nonprofit_voice_profile']['Row'];
export type VoiceProfileInsert = DbTables['nonprofit_voice_profile']['Insert'];
export type VoiceProfileUpdate = DbTables['nonprofit_voice_profile']['Update'];

export type LedgerRevision = DbTables['mission_ledger_revisions']['Row'];

export type SuggestedEdit = DbTables['phil_suggested_edits']['Row'];
export type SuggestedEditInsert = DbTables['phil_suggested_edits']['Insert'];

export type SuggestedEditStatusFilter = 'pending' | 'accepted' | 'rejected' | 'superseded' | 'all';

/** Ledger section identifier used by revisions + suggested-edits tables. */
export type LedgerSection = 'mission' | 'pillar' | 'aspiration' | 'voice_profile';

// ─── Internal helpers ─────────────────────────────────────────────────

/**
 * Normalize an `ApiResponse<T | T[] | unknown>` from `api.get/upsert/update`
 * into `ApiResponse<T>`. We use `api.upsert/update` which return a single
 * row, but the type annotation comes back as `unknown` until we narrow.
 */
function asSingle<T>(result: { data: unknown; error: Error | null }): LedgerResult<T> {
  return { data: (result.data as T) ?? null, error: result.error ?? null };
}

function asList<T>(result: {
  data: unknown;
  error: Error | null;
  count?: number;
}): LedgerListResult<T> {
  return {
    data: (result.data as T[]) ?? [],
    error: result.error ?? null,
    count: result.count,
  };
}

// ─── Mission (one row per org) ────────────────────────────────────────

/**
 * Fetch the mission row for a nonprofit. Returns `null` when no row exists.
 * RLS: admin RW; volunteer read; donor none.
 */
export async function getMission(nonprofitId: Uuid): Promise<LedgerResult<Mission>> {
  const result = await api.list(
    'nonprofit_mission',
    { nonprofit_id: nonprofitId },
    { limit: 1, not: { deleted_at: null } },
  );
  if (result.error) return { data: null, error: result.error };
  const rows = (result.data as Mission[]) || [];
  return { data: rows[0] ?? null, error: null };
}

/**
 * Insert-or-replace the mission row. Used during bootstrap and admin "reset"
 * flows. Writes a revision row via trigger. RLS: admin-only.
 */
export async function upsertMission(
  nonprofitId: Uuid,
  payload: Omit<MissionInsert, 'nonprofit_id'>,
): Promise<LedgerResult<Mission>> {
  const insert: MissionInsert = { ...payload, nonprofit_id: nonprofitId };
  return asSingle<Mission>(
    await api.upsert('nonprofit_mission', insert, { onConflict: 'nonprofit_id' }),
  );
}

/**
 * Patch the mission row in place. Trigger writes a revision row.
 * RLS: admin-only.
 */
export async function updateMission(
  nonprofitId: Uuid,
  patch: MissionUpdate,
): Promise<LedgerResult<Mission>> {
  return asSingle<Mission>(
    await api.update('nonprofit_mission', nonprofitId, patch, { column: 'nonprofit_id' }),
  );
}

// ─── Pillars (3-9 per org) ────────────────────────────────────────────

/**
 * List pillars for a nonprofit. Active only by default; pass
 * `{ includeArchived: true }` to surface archived pillars for revision
 * history views.
 */
export async function listPillars(
  nonprofitId: Uuid,
  options: { includeArchived?: boolean } = {},
): Promise<LedgerListResult<Pillar>> {
  const filters: Record<string, unknown> = { nonprofit_id: nonprofitId };
  const queryOptions: Record<string, unknown> = {
    orderBy: 'display_order',
    ascending: true,
    not: { deleted_at: null },
  };
  if (!options.includeArchived) {
    queryOptions.not = { deleted_at: null, archived_at: null };
  }
  return asList<Pillar>(await api.list('nonprofit_pillars', filters, queryOptions));
}

/** Create a new pillar. Trigger writes a revision row. RLS: admin-only. */
export async function createPillar(
  nonprofitId: Uuid,
  payload: Omit<PillarInsert, 'nonprofit_id'>,
): Promise<LedgerResult<Pillar>> {
  const insert: PillarInsert = { ...payload, nonprofit_id: nonprofitId };
  return asSingle<Pillar>(await api.create('nonprofit_pillars', insert));
}

/** Patch a pillar in place. Trigger writes a revision row. RLS: admin-only. */
export async function updatePillar(
  _nonprofitId: Uuid,
  pillarId: Uuid,
  patch: PillarUpdate,
): Promise<LedgerResult<Pillar>> {
  return asSingle<Pillar>(await api.update('nonprofit_pillars', pillarId, patch));
}

/**
 * Soft-delete a pillar by stamping `archived_at = now()`. Trigger writes a
 * revision row. Programs and aspirations referencing the pillar via
 * `pillar_id` keep their FK (ON DELETE SET NULL on the foreign key, never
 * triggered here). RLS: admin-only.
 */
export async function archivePillar(
  _nonprofitId: Uuid,
  pillarId: Uuid,
): Promise<LedgerResult<Pillar>> {
  return asSingle<Pillar>(
    await api.update('nonprofit_pillars', pillarId, {
      archived_at: new Date().toISOString(),
    }),
  );
}

// ─── Aspirations ──────────────────────────────────────────────────────

/**
 * List aspirations for a nonprofit. Active only by default; pass
 * `{ includeRetired: true }` for revision-history views. Optionally filter
 * by `pillarId` to fetch the aspirations rolled up under a specific pillar.
 */
export async function listAspirations(
  nonprofitId: Uuid,
  options: { pillarId?: Uuid | null; includeRetired?: boolean } = {},
): Promise<LedgerListResult<Aspiration>> {
  const filters: Record<string, unknown> = { nonprofit_id: nonprofitId };
  if (options.pillarId !== undefined) {
    filters.pillar_id = options.pillarId;
  }
  const queryOptions: Record<string, unknown> = {
    orderBy: 'created_at',
    ascending: true,
  };
  if (!options.includeRetired) {
    queryOptions.not = { deleted_at: null, retired_at: null };
  } else {
    queryOptions.not = { deleted_at: null };
  }
  return asList<Aspiration>(await api.list('nonprofit_aspirations', filters, queryOptions));
}

/** Create a new aspiration. RLS: admin-only. */
export async function createAspiration(
  nonprofitId: Uuid,
  payload: Omit<AspirationInsert, 'nonprofit_id'>,
): Promise<LedgerResult<Aspiration>> {
  const insert: AspirationInsert = { ...payload, nonprofit_id: nonprofitId };
  return asSingle<Aspiration>(await api.create('nonprofit_aspirations', insert));
}

/** Patch an aspiration in place. RLS: admin-only. */
export async function updateAspiration(
  _nonprofitId: Uuid,
  aspirationId: Uuid,
  patch: AspirationUpdate,
): Promise<LedgerResult<Aspiration>> {
  return asSingle<Aspiration>(await api.update('nonprofit_aspirations', aspirationId, patch));
}

/**
 * Soft-retire an aspiration by stamping `retired_at = now()`. Trigger writes
 * a revision row. RLS: admin-only.
 */
export async function retireAspiration(
  _nonprofitId: Uuid,
  aspirationId: Uuid,
): Promise<LedgerResult<Aspiration>> {
  return asSingle<Aspiration>(
    await api.update('nonprofit_aspirations', aspirationId, {
      retired_at: new Date().toISOString(),
    }),
  );
}

// ─── Voice profile (one row per org, admin-only) ──────────────────────

/**
 * Fetch the voice profile for a nonprofit. RLS denies volunteer and donor
 * reads at the database layer; a denied query returns `data: null` rather
 * than throwing.
 */
export async function getVoiceProfile(nonprofitId: Uuid): Promise<LedgerResult<VoiceProfile>> {
  const result = await api.list(
    'nonprofit_voice_profile',
    { nonprofit_id: nonprofitId },
    { limit: 1, not: { deleted_at: null } },
  );
  if (result.error) return { data: null, error: result.error };
  const rows = (result.data as VoiceProfile[]) || [];
  return { data: rows[0] ?? null, error: null };
}

/** Insert-or-replace the voice profile. RLS: admin-only. */
export async function upsertVoiceProfile(
  nonprofitId: Uuid,
  payload: Omit<VoiceProfileInsert, 'nonprofit_id'>,
): Promise<LedgerResult<VoiceProfile>> {
  const insert: VoiceProfileInsert = { ...payload, nonprofit_id: nonprofitId };
  return asSingle<VoiceProfile>(
    await api.upsert('nonprofit_voice_profile', insert, { onConflict: 'nonprofit_id' }),
  );
}

/** Patch the voice profile in place. RLS: admin-only. */
export async function updateVoiceProfile(
  nonprofitId: Uuid,
  patch: VoiceProfileUpdate,
): Promise<LedgerResult<VoiceProfile>> {
  return asSingle<VoiceProfile>(
    await api.update('nonprofit_voice_profile', nonprofitId, patch, {
      column: 'nonprofit_id',
    }),
  );
}

// ─── Revision history (read-only) ─────────────────────────────────────

/**
 * List ledger revisions for an org. Newest first. Optionally filter by
 * section and/or entity id. Writes are trigger-only — the API has no
 * insert/update path for this table.
 */
export async function listRevisions(
  nonprofitId: Uuid,
  options: {
    section?: LedgerSection;
    entityId?: Uuid;
    limit?: number;
    before?: Timestamp;
  } = {},
): Promise<LedgerListResult<LedgerRevision>> {
  const filters: Record<string, unknown> = { nonprofit_id: nonprofitId };
  if (options.section) filters.section = options.section;
  if (options.entityId) filters.entity_id = options.entityId;
  if (options.before) filters.created_at = { lt: options.before };

  return asList<LedgerRevision>(
    await api.list('mission_ledger_revisions', filters, {
      orderBy: 'created_at',
      ascending: false,
      limit: options.limit ?? 50,
    }),
  );
}

// ─── Suggested edits queue (admin RW; volunteer read; donor none) ────

/**
 * List Phil-proposed edits for an org. Defaults to pending only — the
 * common UI ask is "what's in my inbox today". Pass `status: 'all'` for
 * audit views.
 */
export async function listSuggestedEdits(
  nonprofitId: Uuid,
  options: { status?: SuggestedEditStatusFilter; limit?: number } = {},
): Promise<LedgerListResult<SuggestedEdit>> {
  const filters: Record<string, unknown> = { nonprofit_id: nonprofitId };
  const status = options.status ?? 'pending';
  if (status !== 'all') filters.status = status;

  return asList<SuggestedEdit>(
    await api.list('phil_suggested_edits', filters, {
      orderBy: 'created_at',
      ascending: false,
      limit: options.limit ?? 50,
    }),
  );
}

/** Fetch a single suggested edit by id. Used by the review drawer. */
export async function getSuggestedEdit(
  _nonprofitId: Uuid,
  editId: Uuid,
): Promise<LedgerResult<SuggestedEdit>> {
  return asSingle<SuggestedEdit>(await api.get('phil_suggested_edits', editId));
}

/**
 * Insert a new suggested edit. Called by Phil — typically via the service
 * role from an edge function rather than from the dashboard. Kept exposed
 * for internal scripts / fixtures.
 */
export async function createSuggestedEdit(
  nonprofitId: Uuid,
  payload: Omit<SuggestedEditInsert, 'nonprofit_id'>,
): Promise<LedgerResult<SuggestedEdit>> {
  const insert: SuggestedEditInsert = { ...payload, nonprofit_id: nonprofitId };
  return asSingle<SuggestedEdit>(await api.create('phil_suggested_edits', insert));
}

/**
 * Approve a suggested edit. The DB-side path that applies the patch into
 * the target Ledger row lives in the SECURITY DEFINER `apply_suggested_edit`
 * RPC (Sprint 2.1). Until then, the admin UI applies the patch via the
 * normal write functions in this module before calling this to mark the
 * queue row as `accepted`.
 */
export async function approveSuggestedEdit(
  _nonprofitId: Uuid,
  editId: Uuid,
  options: { reviewNotes?: string } = {},
): Promise<LedgerResult<SuggestedEdit>> {
  return asSingle<SuggestedEdit>(
    await api.update('phil_suggested_edits', editId, {
      status: 'accepted',
      decision_reason: options.reviewNotes ?? null,
      decided_at: new Date().toISOString(),
    }),
  );
}

/**
 * Reject a suggested edit. Stamps `status='rejected'`, `decided_at`, and
 * persists the reason for the rejection-reason taxonomy (Sprint 2.1).
 */
export async function rejectSuggestedEdit(
  _nonprofitId: Uuid,
  editId: Uuid,
  options: { reviewNotes?: string } = {},
): Promise<LedgerResult<SuggestedEdit>> {
  return asSingle<SuggestedEdit>(
    await api.update('phil_suggested_edits', editId, {
      status: 'rejected',
      decision_reason: options.reviewNotes ?? null,
      decided_at: new Date().toISOString(),
    }),
  );
}

// ─── Namespace barrel (matches the @api/mindlightApi convention) ─────

/**
 * `missionLedger` is the namespace object the rest of the app imports from
 * `@api`.
 *
 * @example
 *   import { missionLedger } from '@/api';
 *   const { data, error } = await missionLedger.getMission(nonprofitId);
 */
export const missionLedger = {
  // Mission
  getMission,
  upsertMission,
  updateMission,

  // Pillars
  listPillars,
  createPillar,
  updatePillar,
  archivePillar,

  // Aspirations
  listAspirations,
  createAspiration,
  updateAspiration,
  retireAspiration,

  // Voice profile
  getVoiceProfile,
  upsertVoiceProfile,
  updateVoiceProfile,

  // Revisions
  listRevisions,

  // Suggested-edits queue
  listSuggestedEdits,
  getSuggestedEdit,
  createSuggestedEdit,
  approveSuggestedEdit,
  rejectSuggestedEdit,
} as const;
