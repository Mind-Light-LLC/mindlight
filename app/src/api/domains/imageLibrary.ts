import { api } from '../client';
import { resolveNonprofitAssetUrls } from './storage';
import { PUBLIC_MEDIA_BUCKET } from './workspaceLibraryUpload';

/**
 * The image bank read: every image the org has saved, newest first, with a URL
 * the current session can actually render.
 *
 * One source on purpose: `workspace_files` is where the shared upload contract
 * records every door, so an image exists here exactly when an upload genuinely
 * succeeded. Rows in the public media bucket keep their stored URL (fetchable
 * by anyone, which is what makes them usable on public surfaces like event
 * covers); rows in the private assets bucket get a short-lived signed URL for
 * in-app display and are marked not publicly usable, so a picker for a public
 * surface can filter them out honestly instead of handing out a dead link.
 */

export interface LibraryImage {
  id: string;
  title: string;
  /** Renderable by the CURRENT session: raw public URL, or a signed URL. */
  url: string | null;
  storageBucket: string;
  /**
   * True when the STORED url is anonymously fetchable (public media bucket),
   * so the image may be placed on public surfaces (event covers, galleries).
   */
  publiclyUsable: boolean;
  /** The stored URL, exactly as persisted. What a public surface would save. */
  storedUrl: string | null;
  mimeType: string | null;
  createdAt: string | null;
}

export interface ImageLibraryResult {
  data: LibraryImage[];
  error: { message: string } | null;
}

interface ImageRow {
  id: string;
  title: string | null;
  storage_bucket: string;
  public_url: string | null;
  mime_type: string | null;
  created_at: string | null;
}

/** Structural view of the query builder for this one read (no `any`). */
interface ImageSelect {
  eq(column: string, value: string): ImageSelect;
  is(column: string, value: null): ImageSelect;
  like(column: string, pattern: string): ImageSelect;
  order(column: string, options: { ascending: boolean }): ImageSelect;
  limit(count: number): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
interface ImageReadClient {
  from(table: string): { select(columns: string): ImageSelect };
}

/** Newest first, capped well above what a picker grid shows at once. */
const IMAGE_LIST_CAP = 120;

export async function listImageLibrary(nonprofitId: string): Promise<ImageLibraryResult> {
  if (!nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as ImageReadClient;

  const res = await client
    .from('workspace_files')
    .select('id, title, storage_bucket, public_url, mime_type, created_at')
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .like('mime_type', 'image/%')
    .order('created_at', { ascending: false })
    .limit(IMAGE_LIST_CAP);

  if (res.error) return { data: [], error: res.error };
  const rows = Array.isArray(res.data) ? (res.data as ImageRow[]) : [];

  // Private-bucket rows persist public-form URLs from when nonprofit-assets was
  // public; swap those for signed URLs in ONE batched round-trip. Public media
  // URLs pass through resolveNonprofitAssetUrls untouched by construction.
  let displayUrls: Array<string | null> = rows.map((row) => row.public_url);
  try {
    displayUrls = await resolveNonprofitAssetUrls(displayUrls);
  } catch {
    // fail soft: an unresolved private URL degrades to a broken thumbnail,
    // never a blank library
  }

  return {
    data: rows.map((row, i) => ({
      id: row.id,
      title: row.title?.trim() || 'Untitled image',
      url: displayUrls[i],
      storageBucket: row.storage_bucket,
      publiclyUsable: row.storage_bucket === PUBLIC_MEDIA_BUCKET,
      storedUrl: row.public_url,
      mimeType: row.mime_type,
      createdAt: row.created_at,
    })),
    error: null,
  };
}
