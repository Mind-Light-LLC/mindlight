import imageCompression from 'browser-image-compression';
import { getEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import { api } from '../client';

/**
 * Guest capture links: the workspace side that manages them, and the phone side
 * that sends through one.
 *
 * Both halves live here, in `src/api`, for the same reason every other upload
 * does: this is the only place allowed to touch `supabase.storage` directly, and
 * `uploadDoors.test.ts` fails the build if a door outside it tries. The guest
 * page therefore calls ONE function and never learns that an upload is three
 * round trips.
 *
 * WHY THIS IS NOT `uploadWorkspaceFile`. The shared upload contract writes
 * `workspace_files` from the browser under the caller's own RLS. A guest has no
 * session and no RLS identity, so there is nothing for that path to authorize
 * against. Everything here is decided server-side in the `media-capture` Edge
 * function against the token, and the browser only carries bytes to a signed key
 * the server chose. The two paths agree where it matters: same bucket, same
 * `<nonprofitId>/media/...` path shape, same `workspace_files` row, so a photo
 * sent from a volunteer's phone shelves and renders exactly like one added from
 * a laptop.
 */

/** One capture link as the workspace sees it. The raw token is not here. */
export interface CaptureLink {
  id: string;
  label: string | null;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string | null;
  uploadCount: number;
  maxUploads: number;
  /** Live right now: not revoked, not expired, not used up. */
  active: boolean;
}

/** What the guest page paints before anyone picks a file. */
export interface CaptureTarget {
  org: { id: string; name: string | null; logoUrl: string | null };
  label: string | null;
  expiresAt: string;
  remaining: number;
  /** Mime types storage will keep. For copy, never for the picker's `accept`. */
  keeps: string[];
  maxBytes: number;
}

export interface MintedCaptureLink {
  /** Returned ONCE. There is no way to read it back. */
  token: string;
  link: CaptureLink;
}

/**
 * A failure, plus the one thing a guest page has to know about it: did we
 * actually hear back?
 *
 * That distinction is not pedantry, it is the difference between two sentences
 * a volunteer standing outside needs to tell apart. If the server answered, the
 * message is one WE wrote about their link and it is safe and useful to show.
 * If nothing answered, the raw text is a transport string like "Failed to
 * fetch", which tells them their link is broken when their signal is.
 */
export interface CaptureError {
  message: string;
  /** True when the server answered, so `message` is our own copy. */
  answered: boolean;
}

type Result<T> = { data: T | null; error: CaptureError | null };

/**
 * `api.invoke` resolves rather than throws, and reports failure on `error`.
 * Every wrapper here funnels through this so a caller cannot mistake a returned
 * error for success, which is the failure mode the client's own contract note
 * warns about.
 *
 * A 4xx means the function ran and refused; anything else (no status at all on a
 * transport failure, or a 5xx) means the caller never got an answer they can act
 * on, and `answered: false` tells the page to write its own sentence.
 */
async function call<T>(body: Record<string, unknown>): Promise<Result<T>> {
  const { data, error } = await api.invoke('media-capture', body);
  if (error) {
    const status = getEdgeInvokeDetails(error)?.status;
    const answered = typeof status === 'number' && status >= 400 && status < 500;
    return {
      data: null,
      error: { message: error.message || 'Something went wrong.', answered },
    };
  }
  return { data: (data ?? null) as T | null, error: null };
}

/** The public URL a guest opens. Same origin as the workspace, no login behind it. */
export function captureLinkUrl(token: string, origin?: string): string {
  const base =
    origin ?? (typeof window === 'undefined' ? 'https://mindlight.studio' : window.location.origin);
  return `${base}/send/${encodeURIComponent(token)}`;
}

/** AUTHED: mint a link. Show the token now; it is unrecoverable afterwards. */
export function mintCaptureLink(input: {
  nonprofitId: string;
  label?: string | null;
  days?: number;
  maxUploads?: number;
}): Promise<Result<MintedCaptureLink>> {
  return call<MintedCaptureLink>({ action: 'mint', ...input });
}

/** AUTHED: every link this organization has, metadata only. */
export async function listCaptureLinks(nonprofitId: string): Promise<Result<CaptureLink[]>> {
  const res = await call<{ links: CaptureLink[] }>({ action: 'list', nonprofitId });
  if (res.error) return { data: null, error: res.error };
  return { data: res.data?.links ?? [], error: null };
}

/** AUTHED: turn a link off now. */
export function revokeCaptureLink(nonprofitId: string, linkId: string): Promise<Result<unknown>> {
  return call({ action: 'revoke', nonprofitId, linkId });
}

/** PUBLIC: resolve a token without spending an upload slot. */
export function resolveCaptureLink(token: string): Promise<Result<CaptureTarget>> {
  return call<CaptureTarget>({ action: 'resolve', token });
}

/**
 * Shrink a phone photo before it goes anywhere, and get off HEIC while doing it.
 *
 * Two jobs, one pass, and the second is the one that decides whether this
 * feature works at all on an iPhone. `nonprofit-assets` allows jpeg, png, gif
 * and webp and NOT `image/heic` (introspected 2026-08-26), so a camera-roll pick
 * that arrives as HEIC would be refused by storage. Safari can decode HEIC to a
 * canvas, which is what this uses, so the transcode to webp is also the fix.
 *
 * Video passes through untouched: re-encoding it in a browser is not something
 * to do to somebody standing outside on cell signal.
 *
 * Fails SOFT. If compression throws, the original file goes on to `prepare`,
 * which refuses anything the bucket would refuse anyway, with a sentence.
 */
async function prepareForSending(file: File): Promise<File> {
  if (!file.type.toLowerCase().startsWith('image/')) return file;
  try {
    const compressed = await imageCompression(file, {
      maxSizeMB: 1.2,
      maxWidthOrHeight: 2400,
      useWebWorker: true,
      fileType: 'image/webp',
    });
    // Older builds of the library return a Blob rather than a File.
    const name = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([compressed], `${name}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}

/**
 * PUBLIC: send one file through a capture link.
 *
 * Three steps, deliberately in this order:
 *
 *   1. `prepare` claims a slot and returns a signed upload key the SERVER chose.
 *      Nothing the phone sends names an organization, so there is no field to
 *      tamper with.
 *   2. The bytes go straight to storage. They never pass through the function,
 *      and storage independently enforces the bucket's mime allowlist and size
 *      limit, so a caller who lied in step 1 still cannot land a bad object.
 *   3. `complete` records the row, reading size and mime back OFF STORAGE rather
 *      than from anything the phone claimed.
 *
 * A failure in step 2 or 3 has already spent the slot. That is the deliberate
 * trade for a ceiling that actually holds: see the Edge function's header.
 */
export async function sendCapturedFile(
  token: string,
  original: File,
): Promise<{ remaining: number | null; error: CaptureError | null }> {
  const file = await prepareForSending(original);
  const prepared = await call<{
    bucket: string;
    path: string;
    uploadToken: string;
    remaining: number;
  }>({
    action: 'prepare',
    token,
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
  });
  if (prepared.error || !prepared.data) {
    return {
      remaining: null,
      error: prepared.error ?? { message: 'Could not start that upload.', answered: false },
    };
  }

  const { bucket, path, uploadToken } = prepared.data;
  const { error: uploadError } = await api.supabase.storage
    .from(bucket)
    .uploadToSignedUrl(path, uploadToken, file, { contentType: file.type || undefined });
  if (uploadError) {
    return {
      remaining: prepared.data.remaining,
      error: {
        message: 'That file could not be sent. Check your signal and try again.',
        answered: false,
      },
    };
  }

  const recorded = await call<{ recorded: boolean; remaining: number }>({
    action: 'complete',
    token,
    path,
    title: file.name,
  });
  if (recorded.error) return { remaining: prepared.data.remaining, error: recorded.error };
  return { remaining: recorded.data?.remaining ?? prepared.data.remaining, error: null };
}
