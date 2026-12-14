import { api } from '../client';

/**
 * Data module for Phil grant-writing playbooks (`phil_grant_playbooks`).
 *
 * A versioned, auditable record of grant-writing guidance Phil loads as read-only
 * in-turn context (the Phil analog of a Claude Code skill). This browser module is
 * READ-ONLY: it is the data seam any future authoring UI reads through. There is NO
 * write path here (authoring is a deferred slug, platform-admin gated). The in-turn
 * load Phil actually uses runs on the Edge side over the service-role client; this
 * module never touches that path.
 *
 * Reads run through the user-session client under RLS. The table's RLS allows an
 * authenticated read (internal operating guidance, not anonymous public content), so
 * a signed-in user sees the versions; signed out short-circuits to empty.
 *
 * Interim types: `phil_grant_playbooks` is created by the
 * `20260625214500_phil_grant_playbooks` migration but is not in the generated
 * `Database` type until that migration is applied and `npm run types:supabase` has
 * run against the linked project. The structurally-typed query views below avoid
 * `any` in the meantime; replace `PhilGrantPlaybookRow` with
 * `Database['public']['Tables']['phil_grant_playbooks']['Row']` once the type lands.
 * Nothing in this module reads tier, payment, or partnership signals.
 */

/** A grant-writing playbook version row. */
export interface PhilGrantPlaybookRow {
  id: string;
  slug: string;
  version: number;
  title: string;
  body: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

type ErrorShape = { message: string } | null;

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed table.
 * Localized casts only (no `any`); remove when the generated type lands.
 */
interface PlaybookListResult {
  data: unknown;
  error: ErrorShape;
}
interface PlaybookMaybeSingle {
  maybeSingle(): PromiseLike<PlaybookListResult>;
}
interface PlaybookOrder {
  order(column: string, options: { ascending: boolean }): PromiseLike<PlaybookListResult>;
}
interface PlaybookEqActive {
  eq(column: string, value: boolean): PlaybookMaybeSingle;
}
interface PlaybookEqSlug {
  eq(column: string, value: string): PlaybookEqActive & PlaybookOrder;
}
interface PlaybookSelect {
  select(columns: string): PlaybookEqSlug;
}
interface PlaybooksClient {
  from(table: string): PlaybookSelect;
}

/**
 * Structural view for the "all active playbooks" read: select -> eq(is_active) ->
 * chained order. `PlaybookOrderChain` extends `PromiseLike` so it awaits and its
 * `order` returns the same chain (Supabase allows stacked `.order()` calls).
 */
interface PlaybookOrderChain extends PromiseLike<PlaybookListResult> {
  order(column: string, options: { ascending: boolean }): PlaybookOrderChain;
}
interface PlaybookEqActiveList {
  eq(column: string, value: boolean): PlaybookOrderChain;
}
interface PlaybookSelectActive {
  select(columns: string): PlaybookEqActiveList;
}
interface PlaybooksActiveClient {
  from(table: string): PlaybookSelectActive;
}

const TABLE = 'phil_grant_playbooks';

const PLAYBOOK_COLUMNS =
  'id, slug, version, title, body, is_active, created_by, created_at, updated_at';

function client(): PlaybooksClient {
  return api.supabase as unknown as PlaybooksClient;
}

function activeClient(): PlaybooksActiveClient {
  return api.supabase as unknown as PlaybooksActiveClient;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function asRow(data: unknown): PhilGrantPlaybookRow | null {
  return data && typeof data === 'object' ? (data as PhilGrantPlaybookRow) : null;
}

function asRows(data: unknown): PhilGrantPlaybookRow[] {
  return Array.isArray(data) ? (data as PhilGrantPlaybookRow[]) : [];
}

/**
 * The active playbook for a slug (read under RLS). Returns `null` when none is
 * active, when signed out, or when no slug is given. The active row is what the Edge
 * in-turn load injects; this read mirrors it for any future authoring surface.
 */
export async function getActiveGrantPlaybook(slug: string): Promise<PhilGrantPlaybookRow | null> {
  const userId = await currentUserId();
  if (!userId || !slug) return null;
  const res = await client()
    .from(TABLE)
    .select(PLAYBOOK_COLUMNS)
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();
  if (res.error) return null;
  return asRow(res.data);
}

/**
 * All versions for a slug, newest first (read under RLS). Returns `[]` when signed
 * out, when no slug is given, or on a read error, so the caller can render an empty
 * version list without special-casing the failure.
 */
export async function listGrantPlaybookVersions(slug: string): Promise<PhilGrantPlaybookRow[]> {
  const userId = await currentUserId();
  if (!userId || !slug) return [];
  const res = await client()
    .from(TABLE)
    .select(PLAYBOOK_COLUMNS)
    .eq('slug', slug)
    .order('version', { ascending: false });
  if (res.error) return [];
  return asRows(res.data);
}

/**
 * Every active playbook across all slugs, newest first then by title (read under
 * RLS). This is the read the Library -> Playbooks viewer lists: one active row per
 * slug of platform grant-drafting guidance. Returns `[]` when signed out or on a
 * read error, so the caller can render an honest empty state without special-casing
 * the failure. No slug argument: the viewer shows the full active set.
 */
export async function listActiveGrantPlaybooks(): Promise<PhilGrantPlaybookRow[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const res = await activeClient()
    .from(TABLE)
    .select(PLAYBOOK_COLUMNS)
    .eq('is_active', true)
    .order('updated_at', { ascending: false })
    .order('title', { ascending: true });
  if (res.error) return [];
  return asRows(res.data);
}

export const philGrantPlaybooksApi = {
  getActive: getActiveGrantPlaybook,
  listVersions: listGrantPlaybookVersions,
  listActive: listActiveGrantPlaybooks,
};
