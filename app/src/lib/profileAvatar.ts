import { buildUserInitialsAvatarUrl, resolveInitialsSeed } from './userAvatarPlaceholderUrl';

/** One canonical object per user (upsert); must match `storage.objects` RLS first path segment. */
export function canonicalUserAvatarStoragePath(userId: string): string {
  const id = userId.trim().toLowerCase();
  return `${id}/profile.webp`;
}

/**
 * The avatar is always upserted to the same storage path, so its public URL is
 * identical across uploads and the browser/CDN would keep serving the cached old
 * image. Appending a fresh version token makes the stored `avatar_url` a new
 * string each time, busting the image cache and forcing every consumer reading
 * the URL live (team directory, chat, assignee avatars, etc.) to refetch.
 */
export function withAvatarCacheBust(url: string, version: number = Date.now()): string {
  if (!url) return url;
  const base = url.split(/[?#]/)[0];
  return `${base}?v=${version}`;
}

function nonEmptyAvatarUrl(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Resolve an explicit stored or OAuth-provided user avatar URL, checking
 * `avatarUrl`, then `metadata.avatar_url`, then `metadata.picture`.
 */
export function resolveStoredProfileAvatarUrl(args: {
  avatarUrl?: unknown;
  metadata?: Record<string, unknown> | null;
}): string | null {
  return (
    nonEmptyAvatarUrl(args.avatarUrl) ??
    nonEmptyAvatarUrl(args.metadata?.avatar_url) ??
    nonEmptyAvatarUrl(args.metadata?.picture)
  );
}

/** Photo URL from `profiles.avatar_url` / OAuth metadata, or Dicebear initials for empty state. */
export function resolveProfileAvatarSrc(args: {
  avatarUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  fullName?: string | null;
  metadataFullName?: string | null;
  email?: string | null;
}): string {
  const stored = resolveStoredProfileAvatarUrl({
    avatarUrl: args.avatarUrl,
    metadata: args.metadata,
  });
  if (stored) return stored;
  const seed = resolveInitialsSeed({
    fullName: args.fullName,
    metadataFullName:
      args.metadataFullName ??
      (typeof args.metadata?.full_name === 'string' ? args.metadata.full_name : null),
    email: args.email,
  });
  return buildUserInitialsAvatarUrl(seed);
}
