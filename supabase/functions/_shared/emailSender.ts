/**
 * Single source of truth for outbound *sender identity* (From + Reply-To).
 *
 * ── SAFETY INVARIANT (email security — do not weaken) ────────────────────────
 * The envelope From ADDRESS is ALWAYS `VERIFIED_FROM_ADDRESS`
 * (`noreply@mindlight.studio`) — the only domain Resend has verified and the
 * only address that can actually authenticate (SPF/DKIM/DMARC). It is never
 * attacker- or client-controlled; that is exactly the open-relay /
 * brand-impersonation hole the original `LOCKED_FROM` literal guarded against.
 *
 * Only the From DISPLAY-NAME and the Reply-To may vary, and both are hardened:
 *  - `sanitizeDisplayName` strips the header-structural characters `<>"` plus
 *    CR/LF and other control chars. This blocks BOTH header injection AND a
 *    display name that tries to forge an address, e.g. a name of
 *    `Your Bank <noreply@yourbank.com>` collapses to `Your Bank noreply@yourbank.com`
 *    — it can never smuggle a real `<addr@host>` past `buildFrom`.
 *  - `sanitizeReplyTo` returns a value only when it is a single well-formed
 *    address; anything else (CRLF-injected extra headers, multiple addresses,
 *    empty, junk) yields `undefined` so the caller omits Reply-To entirely.
 *
 * For on-behalf-of donor/funder mail we derive the display-name from data the
 * template already carries (e.g. `organizationName`), never a free-form client
 * string, so the friendly "From" reads as the nonprofit while the address that
 * actually authenticates stays locked to the verified domain.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** The ONLY address that may ever appear in an envelope From. Verified in Resend. */
export const VERIFIED_FROM_ADDRESS = 'noreply@mindlight.studio';

/** Default / fallback From display-name for platform (non-on-behalf-of) mail. */
export const BRAND_FROM_NAME = 'Mind Light';

/** Default Reply-To for platform mail (auth, contact form, internal alerts). */
export const DEFAULT_REPLY_TO = 'support@mindlight.studio';

/** Max characters kept in a From display-name (keeps the header compact + sane). */
const MAX_DISPLAY_NAME_LENGTH = 64;

/**
 * Strict single-address matcher. Deliberately conservative: one local part, one
 * domain with a dot, no spaces, no commas, no angle brackets, no CR/LF. A value
 * that does not match this in full is not a safe Reply-To.
 */
const SINGLE_EMAIL_RE = /^[^\s<>"@,]+@[^\s<>"@,]+\.[^\s<>"@,]+$/;

/**
 * Sanitize a From display-name for safe use in an email header.
 *
 * Removes the header-structural characters `<` `>` `"`, all control chars
 * (including CR and LF, which prevents header injection), collapses internal
 * whitespace, trims, and caps the length. Returns `BRAND_FROM_NAME` when the
 * result is empty, so `buildFrom` always yields a non-empty display-name.
 */
export function sanitizeDisplayName(name?: string): string {
  if (typeof name !== 'string') return BRAND_FROM_NAME;
  const cleaned = name
    // 1) Drop all control chars (0x00-0x1F and 0x7F) — includes CR/LF/tab, the
    //    header-injection vector — replacing each with a space.
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    // 2) Drop the header-structural characters that could forge an address.
    .replace(/[<>"]/g, ' ')
    // 3) Collapse whitespace, trim, cap length, trim again.
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DISPLAY_NAME_LENGTH)
    .trim();
  return cleaned.length > 0 ? cleaned : BRAND_FROM_NAME;
}

/**
 * Build the full `From` header. The ADDRESS is ALWAYS `VERIFIED_FROM_ADDRESS`;
 * only the (sanitized) display-name varies. There is no code path by which a
 * caller can change the address.
 */
export function buildFrom(displayName?: string): string {
  return `${sanitizeDisplayName(displayName)} <${VERIFIED_FROM_ADDRESS}>`;
}

/**
 * Validate a candidate Reply-To. Returns the trimmed address only when it is a
 * single well-formed email; otherwise `undefined` (caller omits Reply-To or
 * keeps its own default). Never returns an unvalidated / multi-address value,
 * so a CRLF-injected `a@b\r\nBcc: x@y` or a comma list cannot leak through.
 */
export function sanitizeReplyTo(email?: string): string | undefined {
  if (typeof email !== 'string') return undefined;
  const trimmed = email.trim();
  if (trimmed.length === 0 || trimmed.length > 254) return undefined;
  return SINGLE_EMAIL_RE.test(trimmed) ? trimmed : undefined;
}
