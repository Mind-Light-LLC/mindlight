import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * NONPROFIT PUBLIC DOOR ALIAS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `public.nonprofits.id` is TEXT (a slug or legacy id) and stays the primary
 * key: about 107 `nonprofit_id` columns, the policies, the edge functions and
 * every storage path key on it. `public.nonprofits.public_id` (uuid, unique,
 * migration 20261028043129) is the alias the one dashboard door accepts.
 *
 * The door resolves uuid first, legacy text second (decision 2026-10-27). A
 * uuid-shaped `:id` is looked up here and swapped for the text id BEFORE the
 * unchanged membership check in `@lib/dashboardAccess`; a uuid that resolves to
 * nothing is handed to that check as-is, so it falls into the existing
 * not-a-member path. Text ids never touch this module.
 *
 * Split from `nonprofits.ts`, which sits at the 400-line hard cap.
 */

const NONPROFIT_PUBLIC_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type NonprofitDoorAlias = {
  /** The text primary key every other table keys on. */
  id: string;
  name: string | null;
};

export type NonprofitDoorAliasResult = {
  data: NonprofitDoorAlias | null;
  error: Error | null;
};

/** True when a dashboard `:id` is shaped like the uuid alias rather than a text id. */
export function isNonprofitPublicId(value: string | null | undefined): value is string {
  return typeof value === 'string' && NONPROFIT_PUBLIC_ID_RE.test(value.trim());
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    return new Error(typeof message === 'string' ? message : 'Nonprofit door lookup failed.');
  }
  return new Error('Nonprofit door lookup failed.');
}

/**
 * Resolve a uuid door alias to the nonprofit's text id and name.
 *
 * `data: null, error: null` means no nonprofit carries that alias (or RLS hides
 * it from this session), which the door treats like any unknown id. Only a
 * transport or query failure is an `error`.
 */
export async function getNonprofitByPublicId(publicId: string): Promise<NonprofitDoorAliasResult> {
  if (!isNonprofitPublicId(publicId)) {
    return { data: null, error: new Error('Nonprofit public id must be a uuid.') };
  }
  try {
    const { data, error } = await api.list(
      'nonprofits',
      { public_id: publicId.trim().toLowerCase() },
      { select: 'id, name', limit: 1 },
    );
    if (error) return { data: null, error: toError(error) };
    const row = Array.isArray(data) ? (data[0] as Partial<NonprofitDoorAlias> | undefined) : null;
    if (!row || typeof row.id !== 'string' || !row.id) return { data: null, error: null };
    return {
      data: { id: row.id, name: typeof row.name === 'string' ? row.name : null },
      error: null,
    };
  } catch (error) {
    return { data: null, error: toError(error) };
  }
}

/**
 * The door's id step: uuid first, legacy text second.
 *
 * Returns the text id a uuid alias resolves to; otherwise the input unchanged
 * (a text id, or a uuid nobody carries, which the membership check then
 * refuses exactly as it refuses any unknown id). Never throws: a lookup error
 * also falls through to the membership check with the uuid, so a transient
 * read failure cannot open a door that the id alone would not.
 */
export async function resolveDoorNonprofitId(
  requested: string | null | undefined,
): Promise<string | null> {
  if (!requested) return null;
  if (!isNonprofitPublicId(requested)) return requested;
  const { data } = await getNonprofitByPublicId(requested);
  return data?.id ?? requested;
}
