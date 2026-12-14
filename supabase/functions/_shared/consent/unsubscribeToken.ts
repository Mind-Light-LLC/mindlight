/**
 * Unsubscribe token mint and verify (Edge / Deno runtime).
 *
 * An unsubscribe link is clicked by someone who is not signed in, from an email
 * client, possibly years later. So it cannot depend on a session, and it must not
 * be guessable: an attacker who can forge one can unsubscribe an organization's
 * entire donor list.
 *
 * NO PERSONAL DATA IN THE URL. The token carries a SHA-256 hash of the recipient
 * identity, never the address itself. Two consequences, both deliberate:
 *
 *   - The link cannot leak an email address through a referrer header, a proxy
 *     log, a browser history entry, or a screenshot.
 *   - The suppression list stores the same hash, so the platform's list of people
 *     who opted out contains no plaintext addresses at all. The send path hashes
 *     each recipient and checks for the hash. That is a materially better posture
 *     than a table full of the email addresses of people who asked to be left
 *     alone.
 *
 * The cost is that the confirmation page cannot echo the address back. It says
 * "this address" instead. That is the right trade.
 *
 * TOKENS ARE SIGNED, NOT STORED-AND-LOOKED-UP. An HMAC over the payload means
 * verification needs no database round trip and no token table to grow forever.
 * A row is still written when someone actually unsubscribes, because that is the
 * evidentiary record; the token itself is stateless.
 *
 * FAILS CLOSED. With no secret configured, minting throws and verification
 * returns null. A silently unsigned token would be a forgeable one.
 */

import { encodeBase64Url, decodeBase64Url } from 'jsr:@std/encoding@0.224.3/base64url';
import type { ConsentChannel } from './consentTypes.ts';

/** Bump when the payload shape changes so old tokens fail cleanly. */
const TOKEN_VERSION = 1;

/** What a verified token proves. */
export interface UnsubscribePayload {
  readonly version: number;
  readonly nonprofitId: string;
  readonly channel: ConsentChannel;
  /** SHA-256 of the recipient identity, scoped to this organization. */
  readonly subjectHash: string;
  /** Issue time, epoch seconds. Retained for audit, not for expiry. */
  readonly issuedAt: number;
}

function requireSecret(): string {
  const secret = (Deno.env.get('UNSUBSCRIBE_TOKEN_SECRET') ?? '').trim();
  if (secret.length < 32) {
    throw new Error(
      'UNSUBSCRIBE_TOKEN_SECRET is missing or too short (need 32+ chars). Refusing to mint a forgeable unsubscribe token.',
    );
  }
  return secret;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hash a recipient identity, scoped to the organization.
 *
 * Scoping by nonprofit id is what stops the same hash being a cross-org
 * identifier: unsubscribing from one organization must not reveal that the same
 * person is on another organization's list, and must not unsubscribe them from it.
 *
 * Emails are lowercased and trimmed first, so casing variants collapse to one
 * suppression entry. Phone numbers should be passed already in E.164.
 */
export async function hashSubject(
  nonprofitId: string,
  channel: ConsentChannel,
  subject: string,
): Promise<string> {
  const normalized =
    channel === 'email' ? subject.trim().toLowerCase() : subject.replace(/[^\d+]/g, '');
  const material = `${TOKEN_VERSION}:${nonprofitId}:${channel}:${normalized}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material));
  return toHex(new Uint8Array(digest));
}

/** Mint a signed, opaque unsubscribe token. Throws when no secret is configured. */
export async function mintUnsubscribeToken(input: {
  nonprofitId: string;
  channel: ConsentChannel;
  subject: string;
  issuedAt?: number;
}): Promise<string> {
  const secret = requireSecret();
  const subjectHash = await hashSubject(input.nonprofitId, input.channel, input.subject);
  const payload: UnsubscribePayload = {
    version: TOKEN_VERSION,
    nonprofitId: input.nonprofitId,
    channel: input.channel,
    subjectHash,
    issuedAt: input.issuedAt ?? Math.floor(Date.now() / 1000),
  };
  const body = encodeBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return `${body}.${encodeBase64Url(new Uint8Array(signature))}`;
}

/**
 * Verify a token and return its payload, or null when it is malformed, unsigned,
 * tampered with, or minted under a different version.
 *
 * Uses `crypto.subtle.verify` rather than comparing strings, so the comparison is
 * not a timing oracle on the signature.
 */
export async function verifyUnsubscribeToken(
  token: string | null | undefined,
): Promise<UnsubscribePayload | null> {
  try {
    const raw = (token ?? '').trim();
    if (raw.length === 0 || raw.length > 4096) return null;
    const separator = raw.lastIndexOf('.');
    if (separator <= 0 || separator === raw.length - 1) return null;

    const body = raw.slice(0, separator);
    const signature = raw.slice(separator + 1);

    const key = await hmacKey(requireSecret());
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      // Copied into a fresh view: TypedArrays are generic over their buffer
      // now, and a Uint8Array<ArrayBufferLike> no longer satisfies BufferSource.
      new Uint8Array(decodeBase64Url(signature)),
      new TextEncoder().encode(body),
    );
    if (!valid) return null;

    const parsed = JSON.parse(new TextDecoder().decode(decodeBase64Url(body))) as Record<
      string,
      unknown
    >;
    if (parsed.version !== TOKEN_VERSION) return null;
    if (typeof parsed.nonprofitId !== 'string' || parsed.nonprofitId.length === 0) return null;
    if (parsed.channel !== 'email' && parsed.channel !== 'sms') return null;
    if (typeof parsed.subjectHash !== 'string' || !/^[0-9a-f]{64}$/.test(parsed.subjectHash)) {
      return null;
    }

    return {
      version: TOKEN_VERSION,
      nonprofitId: parsed.nonprofitId,
      channel: parsed.channel,
      subjectHash: parsed.subjectHash,
      issuedAt: typeof parsed.issuedAt === 'number' ? parsed.issuedAt : 0,
    };
  } catch {
    return null;
  }
}

/**
 * The public unsubscribe URL for a token.
 *
 * Always on mindlight.studio, never the raw Supabase functions host: the link
 * appears in mail sent on a nonprofit's behalf, and a stranger's domain in that
 * position reads as a phishing link and gets the message reported. The
 * `/unsubscribe` path is rewritten to the Edge function in CloudFront response headers.
 */
export function buildUnsubscribeUrl(token: string): string {
  const base = (Deno.env.get('PUBLIC_SITE_URL') ?? 'https://www.mindlight.studio').replace(
    /\/+$/,
    '',
  );
  return `${base}/unsubscribe?t=${encodeURIComponent(token)}`;
}
