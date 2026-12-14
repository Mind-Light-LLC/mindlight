import { api } from '../client';

/**
 * Data module for persisted donor segments (`donor_segments`).
 *
 * A donor segment is a named, reusable filter definition the donor workspace
 * segment builder (src/features/donors/donor-segment-builder) saves for an org.
 * The `definition` payload is an opaque object at this layer: its shape (amount
 * range, gift count, recency, affinity tiers, sources, ...) is owned and
 * validated by the client segment builder, so a new filter never needs a new
 * domain or a new column.
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs
 * as the signed-in user, so the table's RLS policies (read/insert/update/delete,
 * all gated by nonprofit_team membership, insert also pinned to created_by =
 * auth.uid()) are the authority. Nothing here reads tier, payment, or
 * partnership signals.
 */

/**
 * Interim row type for `donor_segments`. The table is added by the migration in
 * this slice but is not applied to the linked project yet, so it is absent from
 * the generated `Database` type. Once the migration is applied and
 * `npm run types:supabase` regenerates (in a Supabase-linked environment),
 * replace this with `Database['public']['Tables']['donor_segments']['Row']`.
 *
 * TODO: npm run types:supabase (then swap this local type for the generated Row)
 */
export interface DonorSegment {
  id: string;
  nonprofit_id: string;
  name: string;
  /** Filter criteria; shape validated by the segment builder, not here. */
  definition: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Input for creating a segment. `created_by` is set internally to auth.uid(). */
export interface CreateDonorSegmentInput {
  nonprofit_id: string;
  name: string;
  definition: Record<string, unknown>;
}

export interface DonorSegmentsResult {
  data: DonorSegment[];
  error: { message: string } | null;
}

export interface DonorSegmentResult {
  data: DonorSegment | null;
  error: { message: string } | null;
}

export interface DonorSegmentDeleteResult {
  error: { message: string } | null;
}

type ErrorShape = { message: string } | null;

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed
 * table. Localized casts only (no `any`); remove when the generated type lands.
 */
interface SegmentSelect {
  eq(
    column: string,
    value: string,
  ): SegmentSelect & { order(column: string, options: { ascending: boolean }): SegmentOrder };
}
interface SegmentOrder extends PromiseLike<{ data: unknown; error: ErrorShape }> {
  order(column: string, options: { ascending: boolean }): SegmentOrder;
}
interface SegmentSingle {
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface SegmentInsert {
  select(columns: string): SegmentSingle;
}
interface SegmentDelete {
  eq(column: string, value: string): PromiseLike<{ error: ErrorShape }>;
}
interface SegmentTable {
  select(columns: string): SegmentSelect;
  insert(values: Record<string, unknown>): SegmentInsert;
  delete(): SegmentDelete;
}
interface SegmentsClient {
  from(table: string): SegmentTable;
}

const TABLE = 'donor_segments';

const SEGMENT_COLUMNS = 'id, nonprofit_id, name, definition, created_by, created_at, updated_at';

function asRows(data: unknown): DonorSegment[] {
  return Array.isArray(data) ? (data as DonorSegment[]) : [];
}

function asRow(data: unknown): DonorSegment | null {
  return data && typeof data === 'object' ? (data as DonorSegment) : null;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): SegmentsClient {
  return api.supabase as unknown as SegmentsClient;
}

/**
 * All saved segments for one org, newest first (read under RLS, org-membership
 * scoped). Empty when signed out or missing the nonprofit id.
 */
export async function listDonorSegments(nonprofitId: string): Promise<DonorSegmentsResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(SEGMENT_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .order('created_at', { ascending: false });
  return { data: asRows(res.data), error: res.error };
}

/**
 * Create one segment under the user session. `created_by` is set to the current
 * `auth.uid()` (so the RLS insert policy passes). Returns an error without
 * inserting when signed out or missing required fields.
 */
export async function createDonorSegment(
  input: CreateDonorSegmentInput,
): Promise<DonorSegmentResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  if (!input.nonprofit_id || !input.name.trim()) {
    return { data: null, error: { message: 'Missing nonprofit id or name' } };
  }
  const res = await client()
    .from(TABLE)
    .insert({
      nonprofit_id: input.nonprofit_id,
      name: input.name.trim(),
      definition: input.definition ?? {},
      created_by: userId,
    })
    .select(SEGMENT_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Delete one segment under RLS. Returns an error without writing when signed out. */
export async function deleteDonorSegment(id: string): Promise<DonorSegmentDeleteResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client().from(TABLE).delete().eq('id', id);
  return { error: res.error };
}
