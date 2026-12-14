import { api } from '../client';
import { resolveNonprofitAssetUrls } from './storage';
import { PUBLIC_MEDIA_BUCKET, type UploadSource } from './workspaceLibraryUpload';

/**
 * The organization's photos and films, shelved the way a person thinks about
 * them rather than the way they were stored.
 *
 * One source, `workspace_files`, which is where the shared upload contract
 * records every door. A file appears here exactly when an upload genuinely
 * succeeded, and the DOOR it came through is what decides its shelf. That is
 * why this reads `source_system` rather than inventing a `category` column:
 * every existing photo in every workspace already carries its door, so the
 * library is populated on the day it ships instead of starting empty and
 * waiting for people to re-file things.
 *
 * Public and private are not a labelling choice here either. A row in
 * `nonprofit-public-media` keeps its stored URL, which is anonymously
 * fetchable and therefore usable on the public profile. A row in the private
 * assets bucket gets a short-lived signed URL for display and is marked not
 * publicly usable, so a picker for a public surface can filter it out honestly
 * rather than handing a visitor a dead link.
 */

export type MediaShelf = 'team' | 'programs' | 'events' | 'admin';

export interface MediaShelfSpec {
  id: MediaShelf;
  label: string;
  /** One line telling somebody what belongs on this shelf. */
  blurb: string;
  /** The door an upload made HERE goes through. */
  door: UploadSource;
  /** True when this shelf's door writes to a public bucket. */
  publiclyUsable: boolean;
  /** Whether this shelf accepts film files as well as photos. */
  acceptsVideo: boolean;
}

/**
 * The four shelves, in the order they read.
 *
 * `admin` accepts video and the other three do not, and that is enforced by
 * storage rather than by this list: `nonprofit-public-media` allows four image
 * mime types and nothing else. Saying so here keeps the file picker honest
 * instead of letting an upload fail at the bucket with a raw error.
 */
export const MEDIA_SHELVES: readonly MediaShelfSpec[] = [
  {
    id: 'team',
    label: 'Team photos',
    blurb: 'The people who do the work. These can go on your public profile.',
    door: 'team_photo',
    publiclyUsable: true,
    acceptsVideo: false,
  },
  {
    id: 'programs',
    label: 'Photos of programs',
    blurb: 'The work itself. A program card shows one of these to a visitor.',
    door: 'program_cover',
    publiclyUsable: true,
    acceptsVideo: false,
  },
  {
    id: 'events',
    label: 'Photos of events',
    blurb: 'Nights you hosted, and the ones coming up.',
    door: 'event_header',
    publiclyUsable: true,
    acceptsVideo: false,
  },
  {
    id: 'admin',
    label: 'Admin',
    blurb:
      'Everything internal: letterheads, receipts, screenshots, raw footage, and anything uploaded elsewhere in the workspace. Films live here because only the private bucket accepts video.',
    door: 'admin_media',
    publiclyUsable: false,
    acceptsVideo: true,
  },
] as const;

/**
 * Door to shelf. Anything not named here lands on `admin`, on purpose: a photo
 * uploaded through a door this map has not learned about is still the
 * organization's photo, and dropping it would make the library quietly
 * incomplete. Admin's blurb says so.
 */
const SHELF_BY_DOOR: ReadonlyMap<string, MediaShelf> = new Map([
  ['team_photo', 'team' as MediaShelf],
  ['program_cover', 'programs' as MediaShelf],
  ['event_header', 'events' as MediaShelf],
  ['event_asset', 'events' as MediaShelf],
  ['admin_media', 'admin' as MediaShelf],
  // Sent from a phone through a guest capture link. Mapped EXPLICITLY rather
  // than left to the Admin fallback below, because the two mean different
  // things: the fallback says "we have not decided", and this is a decision.
  //
  // Admin because that is where the private bucket's rows belong and because
  // nobody signed in to say what it was of. A guest sends what they saw; a
  // member decides whether it is a program photo, a team photo, or nothing. The
  // grid chips it with the link it arrived through so that decision has the one
  // fact it needs.
  ['guest_capture', 'admin' as MediaShelf],
]);

export function shelfForDoor(door: string | null | undefined): MediaShelf {
  return SHELF_BY_DOOR.get((door ?? '').trim()) ?? 'admin';
}

export function mediaShelfSpec(shelf: MediaShelf): MediaShelfSpec {
  return MEDIA_SHELVES.find((s) => s.id === shelf) ?? MEDIA_SHELVES[3];
}

export interface MediaItem {
  id: string;
  title: string;
  shelf: MediaShelf;
  /** Renderable by the CURRENT session: raw public URL, or a signed one. */
  url: string | null;
  /** The stored URL exactly as persisted. What a public surface would save. */
  storedUrl: string | null;
  /** True when the stored URL is anonymously fetchable. */
  publiclyUsable: boolean;
  kind: 'image' | 'video';
  mimeType: string | null;
  sizeBytes: number | null;
  /** The door it came through, kept so the shelf can be explained. */
  door: string | null;
  /** The record it belongs to, when the door attached it to one. */
  recordId: string | null;
  createdAt: string | null;
}

export interface MediaLibraryResult {
  data: MediaItem[];
  error: { message: string } | null;
}

interface MediaRow {
  id: string;
  title: string | null;
  storage_bucket: string;
  public_url: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  source_system: string | null;
  source_record_id: string | null;
  created_at: string | null;
}

/** Structural view of the query builder for this one read (no `any`). */
interface MediaSelect {
  eq(column: string, value: string): MediaSelect;
  is(column: string, value: null): MediaSelect;
  or(filter: string): MediaSelect;
  order(column: string, options: { ascending: boolean }): MediaSelect;
  limit(count: number): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
interface MediaReadClient {
  from(table: string): { select(columns: string): MediaSelect };
}

/** Well above what a grid shows at once, and bounded so a huge library cannot stall the tab. */
const MEDIA_LIST_CAP = 400;

export async function listOrgMedia(nonprofitId: string): Promise<MediaLibraryResult> {
  if (!nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as MediaReadClient;

  const res = await client
    .from('workspace_files')
    .select(
      'id, title, storage_bucket, public_url, mime_type, file_size_bytes, source_system, source_record_id, created_at',
    )
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    // Photos AND films. A single `like('mime_type','image/%')` is what the older
    // image bank does, and it is why an uploaded film was invisible everywhere.
    .or('mime_type.like.image/%,mime_type.like.video/%')
    .order('created_at', { ascending: false })
    .limit(MEDIA_LIST_CAP);

  if (res.error) return { data: [], error: res.error };
  const rows = Array.isArray(res.data) ? (res.data as MediaRow[]) : [];

  // Private-bucket rows persist public-form URLs from when nonprofit-assets was
  // public; swap those for signed URLs in ONE batched round trip. Public media
  // URLs pass through untouched by construction.
  let displayUrls: Array<string | null> = rows.map((row) => row.public_url);
  try {
    displayUrls = await resolveNonprofitAssetUrls(displayUrls);
  } catch {
    // fail soft: an unresolved private URL degrades to one broken thumbnail,
    // never a blank library
  }

  return {
    data: rows.map((row, i) => ({
      id: row.id,
      title: row.title?.trim() || 'Untitled',
      shelf: shelfForDoor(row.source_system),
      url: displayUrls[i],
      storedUrl: row.public_url,
      publiclyUsable: row.storage_bucket === PUBLIC_MEDIA_BUCKET,
      kind: (row.mime_type ?? '').toLowerCase().startsWith('video/') ? 'video' : 'image',
      mimeType: row.mime_type,
      sizeBytes: row.file_size_bytes,
      door: row.source_system,
      recordId: row.source_record_id,
      createdAt: row.created_at,
    })),
    error: null,
  };
}

/** Group a flat list onto its shelves, keeping the newest-first order inside each. */
export function groupMediaByShelf(items: MediaItem[]): Record<MediaShelf, MediaItem[]> {
  const out: Record<MediaShelf, MediaItem[]> = { team: [], programs: [], events: [], admin: [] };
  for (const item of items) out[item.shelf].push(item);
  return out;
}
