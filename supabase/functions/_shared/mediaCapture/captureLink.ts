/**
 * Guest capture links: the token, the claim, and where the bytes land.
 *
 * The pure and near-pure half of the `media-capture` Edge function, kept out of
 * the router so the parts a reviewer has to be certain about are readable in one
 * sitting: how a token is minted, how it is hashed, what mime types are allowed,
 * and how the storage key is composed.
 *
 * THE TOKEN IS THE ENTIRE AUTHORIZATION BOUNDARY, because the caller has no
 * account. Three properties follow, and none of them is optional:
 *
 *   1. 32 bytes from `crypto.getRandomValues`. Not a uuid, not a slug, not
 *      anything derived from the organization.
 *   2. Only the SHA-256 hex is stored. The raw token is returned exactly once,
 *      at mint, and is unrecoverable afterwards.
 *   3. Validity and quota are decided by ONE atomic statement in the database
 *      (`claim_media_capture_upload`), never by reading the row and then
 *      writing it.
 *
 * WHY THE PRIVATE BUCKET. `nonprofit-public-media` is anonymously readable, so
 * routing an anonymous WRITE into it would let a link holder publish bytes at a
 * stable public URL before anyone at the organization had seen them. It also
 * allows four image mime types and nothing else, so it would refuse every video,
 * and a phone in a program room is at least as likely to be holding a clip as a
 * photo. `nonprofit-assets` is private and takes both. The PATH SHAPE the shared
 * upload contract uses is kept exactly: the first segment is the nonprofit id,
 * which is what `storage_object_nonprofit_id` resolves and therefore what makes
 * every member-side read work unchanged.
 */

const TOKEN_BYTES = 32;

/** The bucket guest media lands in. Private: see the header. */
export const CAPTURE_BUCKET = 'nonprofit-assets';

/**
 * What a phone may send.
 *
 * A strict subset of what the bucket itself allows (introspected 2026-08-26),
 * so a refusal here is a sentence rather than a raw storage error later. HEIC is
 * absent because the BUCKET does not allow it; the guest page transcodes iPhone
 * photos to webp before it ever asks for an upload slot.
 */
export const CAPTURE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'video/mp4',
  'video/quicktime',
] as const;

/** The bucket's own ceiling (`file_size_limit` = 26214400), stated once. */
export const CAPTURE_MAX_BYTES = 25 * 1024 * 1024;

/** Ceilings a minted link may carry. The table CHECKs the same numbers. */
export const MAX_UPLOADS_CEILING = 500;
export const DEFAULT_MAX_UPLOADS = 50;
export const DEFAULT_EXPIRY_DAYS = 30;
export const MAX_EXPIRY_DAYS = 180;

export interface CaptureScope {
  linkId: string;
  nonprofitId: string;
  label: string | null;
  /** Slots left AFTER the claim that produced this scope. */
  remaining: number;
}

/** High-entropy URL-safe token (32 random bytes as base64url). */
export function mintRawToken(): string {
  const bytes = new Uint8Array(TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** SHA-256 hex of a raw token: what is stored, and what a lookup keys on. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Normalise a token off the wire before it is hashed.
 *
 * Returns null rather than throwing, and refuses anything oversized before it
 * reaches the digest, so a caller cannot spend our CPU on a megabyte of garbage.
 */
export function readToken(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 512) return null;
  return trimmed;
}

/** Mirrors the shared upload contract's slug, so stored names look the same. */
export function slugifyFileName(value: string): string {
  return (
    value
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 120) || 'upload'
  );
}

/**
 * The storage key for one guest upload.
 *
 * Composed here from the TOKEN's organization, never from anything the caller
 * sent. That is what makes "a guest cannot reach another org's library" a
 * property of the code rather than a hope about validation.
 */
export function captureStoragePath(nonprofitId: string, fileName: string): string {
  return `${nonprofitId}/media/${crypto.randomUUID()}_${slugifyFileName(fileName)}`;
}

/**
 * A guest upload must be inside the path the claim authorised.
 *
 * `complete` takes the path back from the client so it does not have to hold
 * server state between two round trips, which means the path is caller-supplied
 * and has to be re-checked. Anchored on the org prefix and refusing any `..`
 * segment, so a returned path cannot walk out of its own organization.
 */
export function pathBelongsToOrg(path: unknown, nonprofitId: string): path is string {
  if (typeof path !== 'string' || path.length === 0 || path.length > 1024) return false;
  if (path.includes('..')) return false;
  return path.startsWith(`${nonprofitId}/media/`);
}

export interface FileClaim {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export type FileCheck = { ok: true; claim: FileClaim } | { ok: false; message: string };

/**
 * Validate what a phone says it is about to send.
 *
 * This is a first gate, not the only one: storage independently enforces the
 * bucket's mime allowlist and size limit on the signed upload, so a caller who
 * lies here still cannot land a disallowed object. Checking anyway is what turns
 * "upload failed" into a sentence somebody standing in a program room can act on.
 */
export function checkCaptureFile(body: Record<string, unknown>): FileCheck {
  const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
  const mimeType = (typeof body.mimeType === 'string' ? body.mimeType : '').toLowerCase().trim();
  const sizeBytes = Number(body.sizeBytes);

  if (!fileName) return { ok: false, message: 'That file has no name we can store it under.' };
  if (!CAPTURE_MIME_TYPES.includes(mimeType as (typeof CAPTURE_MIME_TYPES)[number])) {
    return { ok: false, message: 'Send a photo or a video. Other files cannot go here.' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, message: 'That file looks empty.' };
  }
  if (sizeBytes > CAPTURE_MAX_BYTES) {
    return { ok: false, message: 'That file is over 25MB. Try a shorter clip or a smaller photo.' };
  }
  return { ok: true, claim: { fileName, mimeType, sizeBytes } };
}

/** Clamp a requested ceiling into what the table will accept. */
export function clampMaxUploads(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MAX_UPLOADS;
  return Math.min(n, MAX_UPLOADS_CEILING);
}

/** Clamp a requested lifetime and return the absolute expiry. */
export function expiryFromDays(value: unknown): string {
  const n = Math.floor(Number(value));
  const days = Number.isFinite(n) && n > 0 ? Math.min(n, MAX_EXPIRY_DAYS) : DEFAULT_EXPIRY_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

/** A label is a human note on a link, not a field anything keys on. */
export function readLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 80);
  return trimmed.length > 0 ? trimmed : null;
}

/** The row shape the non-claiming actions read. */
export interface CaptureLinkRow {
  revoked_at: string | null;
  deleted_at: string | null;
  expires_at: string;
}

/**
 * Is this link still usable for an action that does NOT claim a slot?
 *
 * True for revoked, soft-deleted and expired. It deliberately says NOTHING
 * about the upload ceiling, and that omission is the whole reason this is a
 * named function rather than three inline `if`s.
 *
 * Capacity is decided in exactly one place, the atomic claim in the database. A
 * second opinion here is wrong in both directions:
 *
 *   * On `resolve`, refusing a used-up link renders it as BROKEN, when the
 *     honest page says "this link is full, ask for a new one".
 *   * On `complete`, refusing a used-up link kills the LAST file of every link.
 *     `prepare` has already taken that slot, so `upload_count` equals
 *     `max_uploads` by the time the bytes land, and the guest would watch an
 *     upload succeed and then find nothing in the library, with the object
 *     orphaned in storage.
 */
export function isLinkDead(row: CaptureLinkRow | null | undefined, nowMs: number): boolean {
  if (!row) return true;
  if (row.revoked_at || row.deleted_at) return true;
  return new Date(row.expires_at).getTime() <= nowMs;
}
