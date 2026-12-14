/**
 * Zero-Signup Warm Intro Token Helper + State Machine.
 *
 * Pure Web Crypto SHA-256 token generator, constant-time hash verifier,
 * and explicit lifecycle transition validator for Warm Intro magic links.
 */

export type WarmIntroStatus = 'draft' | 'sent' | 'opened' | 'replied' | 'claimed' | 'expired';

export const WARM_INTRO_TRANSITIONS: Readonly<Record<WarmIntroStatus, readonly WarmIntroStatus[]>> =
  {
    draft: ['sent'],
    sent: ['opened', 'expired'],
    opened: ['replied', 'claimed', 'expired'],
    replied: [],
    claimed: [],
    expired: [],
  };

export interface GenerateWarmIntroTokenOptions {
  byteLength?: number;
  ttlHours?: number;
  now?: Date;
}

export interface GeneratedWarmIntroToken {
  rawToken: string;
  tokenHash: string;
  tokenPrefix: string;
  createdAt: string;
  expiresAt: string;
}

export type WarmIntroVerifyReasonCode =
  | 'valid'
  | 'invalid_token_format'
  | 'hash_mismatch'
  | 'token_expired'
  | 'invalid_status_not_sent'
  | 'invalid_status_terminal';

export interface VerifyWarmIntroTokenInput {
  rawToken: string;
  expectedHash: string;
  status: WarmIntroStatus;
  expiresAt: string;
  now?: Date;
}

export interface WarmIntroTokenVerificationResult {
  valid: boolean;
  reasonCode: WarmIntroVerifyReasonCode;
  reason: string;
  effectiveStatus: WarmIntroStatus;
}

const DEFAULT_BYTE_LENGTH = 32;
const MIN_BYTE_LENGTH = 16;
const MAX_BYTE_LENGTH = 64;
const DEFAULT_TTL_HOURS = 168; // 7 days
const TOKEN_PREFIX_TAG = 'mlwi_';
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Computes the lowercase SHA-256 hex digest of a raw warm intro token using Web Crypto.
 */
export async function hashWarmIntroToken(rawToken: string): Promise<string> {
  const encoded = new TextEncoder().encode(rawToken);
  const digestBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digestBuffer));
}

/**
 * Generates a cryptographically random Zero-Signup Warm Intro magic-link token
 * along with its SHA-256 hash (only the hash is persisted server-side).
 */
export async function generateWarmIntroToken(
  options: GenerateWarmIntroTokenOptions = {},
): Promise<GeneratedWarmIntroToken> {
  const byteLength = options.byteLength ?? DEFAULT_BYTE_LENGTH;
  if (
    !Number.isInteger(byteLength) ||
    byteLength < MIN_BYTE_LENGTH ||
    byteLength > MAX_BYTE_LENGTH
  ) {
    throw new RangeError(
      `byteLength must be an integer between ${MIN_BYTE_LENGTH} and ${MAX_BYTE_LENGTH}.`,
    );
  }

  const ttlHours = options.ttlHours ?? DEFAULT_TTL_HOURS;
  if (!Number.isFinite(ttlHours) || ttlHours <= 0) {
    throw new RangeError('ttlHours must be a positive finite number.');
  }

  const now = options.now ?? new Date();
  const randomBytes = new Uint8Array(byteLength);
  crypto.getRandomValues(randomBytes);

  const rawToken = `${TOKEN_PREFIX_TAG}${bytesToBase64Url(randomBytes)}`;
  const tokenHash = await hashWarmIntroToken(rawToken);
  const tokenPrefix = rawToken.slice(0, 12);
  const expiresAtDate = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);

  return {
    rawToken,
    tokenHash,
    tokenPrefix,
    createdAt: now.toISOString(),
    expiresAt: expiresAtDate.toISOString(),
  };
}

/**
 * Returns true if transitioning a Warm Intro from `from` to `to` is valid.
 */
export function canTransitionWarmIntroStatus(from: WarmIntroStatus, to: WarmIntroStatus): boolean {
  return WARM_INTRO_TRANSITIONS[from].includes(to);
}

/**
 * Validates and returns the target Warm Intro status, or throws if invalid.
 */
export function assertWarmIntroTransition(
  from: WarmIntroStatus,
  to: WarmIntroStatus,
): WarmIntroStatus {
  if (!canTransitionWarmIntroStatus(from, to)) {
    throw new Error(`Invalid warm intro status transition: ${from} -> ${to}`);
  }
  return to;
}

/**
 * Resolves the effective status of a Warm Intro given its expiry timestamp.
 */
export function resolveWarmIntroStatus(
  status: WarmIntroStatus,
  expiresAtIso: string,
  now: Date = new Date(),
): WarmIntroStatus {
  if (status === 'sent' || status === 'opened') {
    const expiresMs = Date.parse(expiresAtIso);
    if (!Number.isFinite(expiresMs) || now.getTime() >= expiresMs) {
      return 'expired';
    }
  }
  return status;
}

/**
 * Verifies a submitted Warm Intro magic-link token against its stored SHA-256 hash,
 * expiry timestamp, and lifecycle state.
 */
export async function verifyWarmIntroToken(
  input: VerifyWarmIntroTokenInput,
): Promise<WarmIntroTokenVerificationResult> {
  const now = input.now ?? new Date();
  const effectiveStatus = resolveWarmIntroStatus(input.status, input.expiresAt, now);

  if (
    !input.rawToken ||
    !input.rawToken.startsWith(TOKEN_PREFIX_TAG) ||
    !SHA256_HEX_REGEX.test(input.expectedHash)
  ) {
    return {
      valid: false,
      reasonCode: 'invalid_token_format',
      reason: 'Warm intro token or stored hash format is invalid.',
      effectiveStatus,
    };
  }

  const computedHash = await hashWarmIntroToken(input.rawToken);
  if (!timingSafeEqualHex(computedHash, input.expectedHash)) {
    return {
      valid: false,
      reasonCode: 'hash_mismatch',
      reason: 'Warm intro token does not match the stored SHA-256 hash.',
      effectiveStatus,
    };
  }

  if (input.status === 'draft') {
    return {
      valid: false,
      reasonCode: 'invalid_status_not_sent',
      reason: 'Warm intro is still in draft state and has not been sent.',
      effectiveStatus,
    };
  }

  if (effectiveStatus === 'expired') {
    return {
      valid: false,
      reasonCode: 'token_expired',
      reason: 'Warm intro magic link has expired.',
      effectiveStatus,
    };
  }

  if (effectiveStatus === 'replied' || effectiveStatus === 'claimed') {
    return {
      valid: false,
      reasonCode: 'invalid_status_terminal',
      reason: `Warm intro has already reached terminal status "${effectiveStatus}".`,
      effectiveStatus,
    };
  }

  return {
    valid: true,
    reasonCode: 'valid',
    reason: 'Warm intro token is valid and active.',
    effectiveStatus,
  };
}
