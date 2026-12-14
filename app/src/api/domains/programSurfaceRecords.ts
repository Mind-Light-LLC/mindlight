import { api } from '../client';
import type { Database, Json } from '@/types/supabase';

/**
 * Data module for program surface records (`program_surface_records`).
 *
 * This is the generic, per-module data backbone for the declarative program
 * surfaces (program home tools). Every stateful module (inventory_catalog,
 * field_sites, volunteer_shifts, ...) stores its rows here, tagged by the
 * module id + type they belong to. The `data` payload is intentionally an
 * opaque object at this layer: its shape is owned and validated by the module
 * renderer in `src/features/program-surfaces`, so a new module type never needs
 * a new domain or a new table.
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs
 * as the signed-in user, so the table's RLS policies (read/insert/update/delete,
 * all gated by nonprofit_team membership, insert also pinned to created_by =
 * auth.uid() and to the parent program's org) are the authority. Nothing in this
 * module reads tier, payment, or partnership signals.
 */

/**
 * Row type for `program_surface_records`, from the generated `Database` type
 * (the table is live and present in `src/types/supabase.ts`).
 *
 * `data` is narrowed from `Json` to `Record<string, unknown>`: the column is
 * `jsonb NOT NULL DEFAULT '{}'` and every writer here sends an object, so the
 * module renderers that spread and key into it are typed against the shape the
 * table actually holds rather than against the union `Json` admits.
 */
type ProgramSurfaceRecordRow = Database['public']['Tables']['program_surface_records']['Row'];

export type ProgramSurfaceRecord = Omit<ProgramSurfaceRecordRow, 'data'> & {
  /** Module-owned payload; shape validated by the module renderer, not here. */
  data: Record<string, unknown>;
};

/** Input for creating a record. `created_by` is set internally to auth.uid(). */
export interface CreateProgramSurfaceRecordInput {
  nonprofit_id: string;
  program_id: string;
  module_id: string;
  module_type: string;
  data: Record<string, unknown>;
  sort_order?: number;
}

/** Patch for updating a record. Only the payload and ordering are user-editable. */
export interface UpdateProgramSurfaceRecordPatch {
  data?: Record<string, unknown>;
  sort_order?: number;
}

export interface ProgramSurfaceRecordsResult {
  data: ProgramSurfaceRecord[];
  error: { message: string } | null;
}

export interface ProgramSurfaceRecordResult {
  data: ProgramSurfaceRecord | null;
  error: { message: string } | null;
}

export interface ProgramSurfaceRecordDeleteResult {
  error: { message: string } | null;
}

const TABLE = 'program_surface_records';

const RECORD_COLUMNS =
  'id, nonprofit_id, program_id, module_id, module_type, data, sort_order, created_by, created_at, updated_at';

/**
 * The generated row carries `data: Json`; the exported record narrows it to the
 * object shape the table holds (see `ProgramSurfaceRecord`). These two helpers
 * are that narrowing, applied once at the boundary.
 */
function asRows(data: ProgramSurfaceRecordRow[] | null): ProgramSurfaceRecord[] {
  return (data ?? []) as ProgramSurfaceRecord[];
}

function asRow(data: ProgramSurfaceRecordRow | null): ProgramSurfaceRecord | null {
  return data as ProgramSurfaceRecord | null;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

/**
 * Records for one module of one program, ordered by `sort_order` then
 * `created_at` (read under RLS, org-membership scoped). Empty when signed out or
 * missing ids.
 */
export async function listRecordsForModule(
  programId: string,
  moduleId: string,
): Promise<ProgramSurfaceRecordsResult> {
  const userId = await currentUserId();
  if (!userId || !programId || !moduleId) return { data: [], error: null };
  const res = await api.supabase
    .from(TABLE)
    .select(RECORD_COLUMNS)
    .eq('program_id', programId)
    .eq('module_id', moduleId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  return { data: asRows(res.data), error: res.error };
}

/**
 * Every record for one program, across all of its modules.
 *
 * `listRecordsForModule` answers "what is in this tool", which is all a module
 * renderer needs. Nothing could answer "what has this program captured", so the
 * canvas metric row, the Records section and the KPI module each had no way to
 * see the rows a tool was collecting three inches above them. This is that read,
 * and it is deliberately one query rather than one per module: a program with
 * five tools should cost one round trip, and the caller groups by `module_id`.
 */
export async function listRecordsForProgram(
  programId: string,
): Promise<ProgramSurfaceRecordsResult> {
  const userId = await currentUserId();
  if (!userId || !programId) return { data: [], error: null };
  const res = await api.supabase
    .from(TABLE)
    .select(RECORD_COLUMNS)
    .eq('program_id', programId)
    .order('created_at', { ascending: true });
  return { data: asRows(res.data), error: res.error };
}

/**
 * Create one record under the user session. `created_by` is set to the current
 * `auth.uid()` (so the RLS insert policy passes). Returns an error without
 * inserting when signed out.
 */
export async function createRecord(
  input: CreateProgramSurfaceRecordInput,
): Promise<ProgramSurfaceRecordResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  const res = await api.supabase
    .from(TABLE)
    .insert({
      nonprofit_id: input.nonprofit_id,
      program_id: input.program_id,
      module_id: input.module_id,
      module_type: input.module_type,
      data: input.data ?? {},
      sort_order: input.sort_order ?? 0,
      created_by: userId,
    })
    .select(RECORD_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/**
 * Update the payload and/or ordering of one record under RLS. Returns an error
 * without writing when signed out.
 */
export async function updateRecord(
  id: string,
  patch: UpdateProgramSurfaceRecordPatch,
): Promise<ProgramSurfaceRecordResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const values: Database['public']['Tables']['program_surface_records']['Update'] = {};
  // A Record<string, unknown> is a Json object at runtime; the generated column
  // type is the wider Json union, so the write side casts once here.
  if (patch.data !== undefined) values.data = patch.data as Json;
  if (patch.sort_order !== undefined) values.sort_order = patch.sort_order;
  const res = await api.supabase
    .from(TABLE)
    .update(values)
    .eq('id', id)
    .select(RECORD_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Delete one record under RLS. Returns an error without writing when signed out. */
export async function removeRecord(id: string): Promise<ProgramSurfaceRecordDeleteResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await api.supabase.from(TABLE).delete().eq('id', id);
  return { error: res.error };
}
