import { api } from '../client';

/**
 * The films on an organization's public profile.
 *
 * Replaces the `nonprofits.video_url` scalar, which held exactly one film and
 * is still populated and still read as a fallback, so nothing breaks for an
 * organization that has not touched this yet.
 *
 * **Link films only, for now, and the reason is storage rather than taste.**
 * `source` allows 'library', and the table takes an `asset_id`, but no public
 * bucket accepts video: `nonprofit-public-media` allows four image mime types,
 * and `nonprofit-assets`, the only bucket that takes video/mp4, is private.
 * A film in the Media Library therefore has no URL an anonymous visitor can
 * fetch, so publishing one would put a dead frame on the profile. The column
 * stays because the decision is a storage-policy one and belongs to a person;
 * this module refuses to create a library film rather than pretending.
 */

export interface OrgFilm {
  id: string;
  nonprofitId: string;
  title: string | null;
  source: 'link' | 'library';
  videoUrl: string | null;
  assetId: string | null;
  showInPublicProfile: boolean;
  sortOrder: number;
}

export interface OrgFilmsResult {
  data: OrgFilm[];
  error: { message: string } | null;
}

interface FilmRow {
  id: string;
  nonprofit_id: string;
  title: string | null;
  source: string;
  video_url: string | null;
  asset_id: string | null;
  show_in_public_profile: boolean;
  sort_order: number;
}

const COLUMNS = 'id,nonprofit_id,title,source,video_url,asset_id,show_in_public_profile,sort_order';

function toFilm(row: FilmRow): OrgFilm {
  return {
    id: row.id,
    nonprofitId: row.nonprofit_id,
    title: row.title,
    source: row.source === 'library' ? 'library' : 'link',
    videoUrl: row.video_url,
    assetId: row.asset_id,
    showInPublicProfile: row.show_in_public_profile,
    sortOrder: row.sort_order,
  };
}

/**
 * An org's film list is a curated profile section, not a feed, so this bound
 * sits far above any real roster and exists so the read cannot ask for a whole
 * table. An unbounded PostgREST read does not throw here: a caller that skips
 * error destructuring renders an empty section instead of failing, which is
 * the defect QH-01 is written against.
 */
const MAX_ORG_FILMS = 200;

/** Every film on an org, in profile order. Soft-deleted rows never appear. */
export async function listOrgFilms(nonprofitId: string): Promise<OrgFilmsResult> {
  if (!nonprofitId) return { data: [], error: null };
  const res = await api.supabase
    .from('nonprofit_films')
    .select(COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .limit(MAX_ORG_FILMS);

  if (res.error) return { data: [], error: { message: res.error.message } };
  const rows = Array.isArray(res.data) ? (res.data as unknown as FilmRow[]) : [];
  return { data: rows.map(toFilm), error: null };
}

/**
 * Add a film by link. Lands hidden: publishing is a separate, deliberate act,
 * which is the same rule the composer's publish confirm enforces everywhere
 * else on this profile.
 */
export async function addOrgFilmLink(input: {
  nonprofitId: string;
  videoUrl: string;
  title?: string | null;
  sortOrder?: number;
}): Promise<{ data: OrgFilm | null; error: { message: string } | null }> {
  const res = await api.supabase
    .from('nonprofit_films')
    .insert({
      nonprofit_id: input.nonprofitId,
      source: 'link',
      video_url: input.videoUrl,
      title: input.title ?? null,
      sort_order: input.sortOrder ?? 0,
      show_in_public_profile: false,
    })
    .select(COLUMNS)
    .single();

  if (res.error) return { data: null, error: { message: res.error.message } };
  return { data: toFilm(res.data as unknown as FilmRow), error: null };
}

export async function updateOrgFilm(
  id: string,
  patch: { showInPublicProfile?: boolean; title?: string | null; sortOrder?: number },
): Promise<{ error: { message: string } | null }> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.showInPublicProfile !== undefined)
    row.show_in_public_profile = patch.showInPublicProfile;
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.sortOrder !== undefined) row.sort_order = patch.sortOrder;

  const res = await api.supabase.from('nonprofit_films').update(row).eq('id', id);
  return { error: res.error ? { message: res.error.message } : null };
}

/** Soft delete, so a film leaves the profile without leaving the record. */
export async function removeOrgFilm(id: string): Promise<{ error: { message: string } | null }> {
  const res = await api.supabase
    .from('nonprofit_films')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);
  return { error: res.error ? { message: res.error.message } : null };
}
