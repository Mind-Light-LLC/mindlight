/**
 * Client reader for `GET /api/v1/public-pass/:serial`.
 *
 * Strict TypeScript. Zero `any`. No em dashes.
 */

export type PublicWalletPassStatus = 'active' | 'expired' | 'revoked';

export interface PublicWalletPassPayload {
  readonly ok: true;
  readonly serial: string;
  readonly platform: 'apple' | 'google';
  readonly status: PublicWalletPassStatus;
  readonly organizationName: string;
  readonly holderName: string;
  readonly incomeBand: string;
  readonly householdSize: number;
  readonly programs: readonly string[];
  readonly goodThrough: string;
  readonly opaquePassToken: string;
  readonly applePkpassConfigured: boolean;
}

export type PublicWalletPassFetchOutcome =
  | { readonly kind: 'loaded'; readonly pass: PublicWalletPassPayload }
  | { readonly kind: 'confidential' }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'error'; readonly message: string };

const SERIAL_SAFE_RE = /^[A-Za-z0-9._-]{3,96}$/;

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((item) => typeof item === 'string');
}

function parsePassPayload(raw: unknown): PublicWalletPassPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.ok !== true || typeof r.serial !== 'string' || typeof r.holderName !== 'string') {
    return null;
  }
  const status: PublicWalletPassStatus =
    r.status === 'revoked' ? 'revoked' : r.status === 'expired' ? 'expired' : 'active';
  const platform: 'apple' | 'google' = r.platform === 'google' ? 'google' : 'apple';
  return {
    ok: true,
    serial: r.serial,
    platform,
    status,
    organizationName: typeof r.organizationName === 'string' ? r.organizationName : 'Mind Light',
    holderName: r.holderName,
    incomeBand: typeof r.incomeBand === 'string' ? r.incomeBand : 'Verified Household',
    householdSize: typeof r.householdSize === 'number' ? r.householdSize : 1,
    programs: isStringArray(r.programs) ? r.programs : ['Food & Community Support'],
    goodThrough: typeof r.goodThrough === 'string' ? r.goodThrough : '',
    opaquePassToken: typeof r.opaquePassToken === 'string' ? r.opaquePassToken : '',
    applePkpassConfigured: r.applePkpassConfigured === true,
  };
}

export async function fetchPublicWalletPass(
  serial: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<PublicWalletPassFetchOutcome> {
  const trimmed = serial.trim();
  if (!SERIAL_SAFE_RE.test(trimmed)) {
    return { kind: 'not_found' };
  }
  try {
    const resp = await fetchImpl(`/api/v1/public-pass/${encodeURIComponent(trimmed)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (resp.status === 403) return { kind: 'confidential' };
    if (resp.status === 404) return { kind: 'not_found' };
    if (!resp.ok) {
      return { kind: 'error', message: `Unable to load pass (HTTP ${resp.status}).` };
    }
    const json: unknown = await resp.json();
    const parsed = parsePassPayload(json);
    if (!parsed) {
      return { kind: 'error', message: 'Received an invalid pass response.' };
    }
    return { kind: 'loaded', pass: parsed };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { kind: 'error', message: 'Request cancelled.' };
    }
    return { kind: 'error', message: 'Network unavailable. Check your connection and try again.' };
  }
}
