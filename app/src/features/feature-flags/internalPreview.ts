/**
 * Safe browser-session dark-flag preview helper for verified `@mindlight.studio` teammates.
 *
 * Lets internal Mind Light staff opt into dark-flagged UI slices in their own browser
 * session (`localStorage`) without writing to `public.org_feature_flags` or affecting
 * any nonprofit customer account. Non-`@mindlight.studio` users ALWAYS receive `orgEnabled`.
 */

export const INTERNAL_PREVIEW_STORAGE_KEY = 'ml_internal_flag_preview_v1' as const;
export const INTERNAL_PREVIEW_WILDCARD_KEY = '*' as const;

const INTERNAL_MINDLIGHT_DOMAIN = 'mindlight.studio';

export type InternalPreviewOverrides = Readonly<Record<string, boolean>>;

export const EMPTY_INTERNAL_PREVIEW_OVERRIDES: InternalPreviewOverrides = Object.freeze({});

/**
 * Returns `true` ONLY for normalized non-empty emails with domain `mindlight.studio`
 * (strict: exactly one `@`, non-empty local part with no whitespace, case-insensitive).
 */
export function isInternalMindlightEmail(email: string | null | undefined): boolean {
  if (typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  if (normalized.length === 0) return false;

  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0) return false;
  if (normalized.indexOf('@', atIndex + 1) !== -1) return false;

  const localPart = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (/\s/.test(localPart)) return false;

  return domain === INTERNAL_MINDLIGHT_DOMAIN;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null;
    }
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function sanitizeOverrides(raw: unknown): InternalPreviewOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return EMPTY_INTERNAL_PREVIEW_OVERRIDES;
  }
  const clean: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const trimmedKey = key.trim();
    if (trimmedKey.length > 0 && typeof value === 'boolean') {
      clean[trimmedKey] = value;
    }
  }
  return Object.keys(clean).length > 0 ? Object.freeze(clean) : EMPTY_INTERNAL_PREVIEW_OVERRIDES;
}

/**
 * Reads internal preview flag overrides from `localStorage`.
 * Never throws in SSR, tests, private browsing, or malformed storage states.
 */
export function readInternalPreviewOverrides(): InternalPreviewOverrides {
  const storage = getSafeLocalStorage();
  if (!storage) return EMPTY_INTERNAL_PREVIEW_OVERRIDES;
  try {
    const raw = storage.getItem(INTERNAL_PREVIEW_STORAGE_KEY);
    if (!raw) return EMPTY_INTERNAL_PREVIEW_OVERRIDES;
    return sanitizeOverrides(JSON.parse(raw));
  } catch {
    return EMPTY_INTERNAL_PREVIEW_OVERRIDES;
  }
}

/**
 * Sets or removes a single browser-session internal preview flag override.
 * Pass `true` / `false` to override a flag (or `'*'` with `true` to preview all dark flags),
 * or `null` / `undefined` to remove that override. Never throws if storage is unavailable.
 */
export function setInternalPreviewOverride(
  flagKey: string,
  enabled: boolean | null | undefined,
): InternalPreviewOverrides {
  const normalizedKey = typeof flagKey === 'string' ? flagKey.trim() : '';
  const current = readInternalPreviewOverrides();
  if (normalizedKey.length === 0) return current;

  const next: Record<string, boolean> = { ...current };
  if (typeof enabled === 'boolean') {
    next[normalizedKey] = enabled;
  } else {
    delete next[normalizedKey];
  }

  const frozen =
    Object.keys(next).length > 0 ? Object.freeze(next) : EMPTY_INTERNAL_PREVIEW_OVERRIDES;
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      if (Object.keys(next).length === 0) {
        storage.removeItem(INTERNAL_PREVIEW_STORAGE_KEY);
      } else {
        storage.setItem(INTERNAL_PREVIEW_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage quota or private-browsing errors.
    }
  }
  return frozen;
}

/**
 * Clears all browser-session internal preview flag overrides. Never throws.
 */
export function clearInternalPreviewOverrides(): InternalPreviewOverrides {
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.removeItem(INTERNAL_PREVIEW_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  return EMPTY_INTERNAL_PREVIEW_OVERRIDES;
}

export interface ResolveEffectiveOrgFlagParams {
  flagKey: string;
  orgEnabled: boolean;
  userEmail: string | null | undefined;
  overrides?: InternalPreviewOverrides | null;
}

/**
 * Resolves the effective flag value for the current user session.
 * - Non-`@mindlight.studio` users ALWAYS receive `orgEnabled` (overrides are ignored).
 * - `@mindlight.studio` users honor an explicit boolean override for `flagKey`,
 *   then `overrides['*'] === true` to preview all dark flags, otherwise `orgEnabled`.
 */
export function resolveEffectiveOrgFlag({
  flagKey,
  orgEnabled,
  userEmail,
  overrides,
}: ResolveEffectiveOrgFlagParams): boolean {
  if (!isInternalMindlightEmail(userEmail)) {
    return orgEnabled;
  }
  if (!overrides) {
    return orgEnabled;
  }
  if (
    Object.prototype.hasOwnProperty.call(overrides, flagKey) &&
    typeof overrides[flagKey] === 'boolean'
  ) {
    return overrides[flagKey];
  }
  if (
    Object.prototype.hasOwnProperty.call(overrides, INTERNAL_PREVIEW_WILDCARD_KEY) &&
    overrides[INTERNAL_PREVIEW_WILDCARD_KEY] === true
  ) {
    return true;
  }
  return orgEnabled;
}
