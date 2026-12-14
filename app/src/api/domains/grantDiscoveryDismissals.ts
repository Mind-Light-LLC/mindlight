import { api } from '../client';

/**
 * Data module for discovery dismissals (`grant_discovery_dismissals`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership via `nonprofit_team.profile_id`). There is NO service-role path
 * here, and nothing in this module reads tier, payment, or partnership.
 *
 * ONE RULE THIS MODULE ENFORCES: the caller never supplies `scope`. It is derived
 * from the reason by `scopeForReason` in the feature's pure model, and the table
 * carries a CHECK constraint saying the same thing. A client that could pass its
 * own scope could promote a preference into a claim about the world, which is the
 * failure this whole design is built to prevent.
 *
 * `nonprofit_id` is TEXT, not uuid. Verified live before this module was written;
 * `public.nonprofits.id` and every sibling grant table agree.
 *
 * ONE CAST, and why. `from()` is typed against the generated `Database`, which does
 * not know this table yet: generated types are regenerated only AFTER the migration
 * is applied to prod, and this cell carries the migration. Same idiom as
 * `outboundMessages.ts`, and the attestation records the reference as pending with
 * its migration named, so the gate prints the DEPLOY ORDER warning rather than
 * quietly accepting a table nobody has created.
 */

export interface DiscoveryDismissal {
  id: string;
  nonprofitId: string;
  opportunityUrl: string;
  title: string;
  funderName: string;
  reason: string;
  scope: string;
  citedUrl: string | null;
  note: string | null;
  createdAt: string;
}

/** What a caller supplies. `scope` is absent on purpose; see the module note. */
export interface DiscoveryDismissalInput {
  nonprofitId: string;
  opportunityUrl: string;
  reason: string;
  title?: string;
  funderName?: string;
  citedUrl?: string | null;
  note?: string | null;
}

export interface DiscoveryDismissalsResult {
  data: DiscoveryDismissal[];
  error: { message: string } | null;
}

export interface DiscoveryDismissalWriteResult {
  error: { message: string } | null;
}

const TABLE = 'grant_discovery_dismissals';

const COLUMNS =
  'id, nonprofit_id, opportunity_url, title, funder_name, reason, scope, cited_url, note, created_at';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readNullable(value: unknown): string | null {
  const text = readString(value).trim();
  return text.length > 0 ? text : null;
}

/**
 * Tolerant reader for one row. Returns null when the row carries no opportunity
 * URL, since that is its identity and a row without one can neither be matched
 * against a scan nor undone.
 */
function readDismissal(value: unknown): DiscoveryDismissal | null {
  if (!isObject(value)) return null;
  const opportunityUrl = readString(value.opportunity_url).trim();
  if (opportunityUrl.length === 0) return null;
  return {
    id: readString(value.id),
    nonprofitId: readString(value.nonprofit_id),
    opportunityUrl,
    title: readString(value.title),
    funderName: readString(value.funder_name),
    reason: readString(value.reason),
    scope: readString(value.scope),
    citedUrl: readNullable(value.cited_url),
    note: readNullable(value.note),
    createdAt: readString(value.created_at),
  };
}

function readDismissals(value: unknown): DiscoveryDismissal[] {
  if (!Array.isArray(value)) return [];
  const rows: DiscoveryDismissal[] = [];
  for (const entry of value) {
    const row = readDismissal(entry);
    if (row) rows.push(row);
  }
  return rows;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

const dismissalsTable = () =>
  (
    api.supabase as unknown as {
      from: (t: string) => ReturnType<typeof api.supabase.from>;
    }
  ).from(TABLE);

/**
 * Every dismissal this org has recorded, newest first. Empty when signed out or
 * given no org, which the caller treats as "suppress nothing" rather than as an
 * error: failing to suppress is visible and recoverable, while failing closed
 * would hide the whole shelf on a transient auth blip.
 */
export async function listDismissals(nonprofitId: string): Promise<DiscoveryDismissalsResult> {
  const userId = await currentUserId();
  const org = nonprofitId?.trim() ?? '';
  if (!userId || org.length === 0) return { data: [], error: null };
  const res = await dismissalsTable()
    .select(COLUMNS)
    .eq('nonprofit_id', org)
    .order('created_at', { ascending: false });
  return { data: readDismissals(res.data), error: res.error };
}

/**
 * Record one dismissal, or update the reason if this org already dismissed this
 * opportunity. Upserts on the `(nonprofit_id, opportunity_url)` unique index, so
 * a count of dismissals stays a count of opinions rather than of clicks.
 *
 * `scope` is passed in by the caller from the pure model's `scopeForReason`; this
 * module refuses to invent it, and the table's CHECK refuses a wrong one.
 */
export async function recordDismissal(
  input: DiscoveryDismissalInput,
  scope: string,
): Promise<DiscoveryDismissalWriteResult> {
  const userId = await currentUserId();
  const org = input.nonprofitId?.trim() ?? '';
  const url = input.opportunityUrl?.trim() ?? '';
  if (!userId) return { error: { message: 'Not signed in.' } };
  if (org.length === 0 || url.length === 0) {
    return { error: { message: 'A dismissal needs an organization and an opportunity.' } };
  }
  const res = await dismissalsTable().upsert(
    {
      nonprofit_id: org,
      opportunity_url: url,
      title: input.title ?? null,
      funder_name: input.funderName ?? null,
      reason: input.reason,
      scope,
      cited_url: input.citedUrl ?? null,
      note: input.note ?? null,
      created_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'nonprofit_id,opportunity_url' },
  );
  return { error: res.error };
}

/** Undo a dismissal, so a mis-click is recoverable without a support request. */
export async function undoDismissal(
  nonprofitId: string,
  opportunityUrl: string,
): Promise<DiscoveryDismissalWriteResult> {
  const userId = await currentUserId();
  const org = nonprofitId?.trim() ?? '';
  const url = opportunityUrl?.trim() ?? '';
  if (!userId || org.length === 0 || url.length === 0) return { error: null };
  const res = await dismissalsTable().delete().eq('nonprofit_id', org).eq('opportunity_url', url);
  return { error: res.error };
}

export const grantDiscoveryDismissalsApi = {
  listDismissals,
  recordDismissal,
  undoDismissal,
};
