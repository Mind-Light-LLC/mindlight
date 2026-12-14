/**
 * The opaque end-user identifier Mind Light sends to Anthropic as
 * `metadata.user_id`, and the ONLY sanctioned way to produce one.
 *
 * WHY THIS EXISTS. Until this module every Anthropic request Mind Light sent
 * carried exactly three headers (`x-api-key`, `anthropic-version`,
 * `Content-Type`) and a body with no `metadata` field at all. No end-user
 * identifier of any kind reached the provider. That is not a privacy win, it is
 * a blind spot: Anthropic's own abuse and misuse detection had nothing to
 * correlate on, so every workspace in the product looked like one undifferentiated
 * API key. If a workspace credential were stolen and used to drive Phil abusively,
 * the provider-side signal would attach to the key covering EVERY customer, and
 * there would be no way for Anthropic to tell us which workspace was involved.
 * The Messages API accepts `metadata.user_id` for exactly this purpose.
 *
 * WHAT A READER MUST NOT ASSUME.
 *
 * 1. **This is not, and must never become, an identity field.** The digest input
 *    is the nonprofit id and the auth user id, both opaque uuids. It must NEVER
 *    be derived from an email, a display name, a phone number, an org slug, or a
 *    raw postal address. Anthropic's own guidance is explicit that `user_id` must
 *    not carry personally identifying information, and the value this function
 *    returns is a hex digest with no recoverable structure. If you are tempted to
 *    fold in something friendlier so a support ticket is easier to trace, that is
 *    the change this comment exists to stop. Trace it on our side, by correlation
 *    id, against our own tables.
 *
 * 2. **It is stable, and the stability is the point.** The same (org, user) pair
 *    yields the same string on every call and across deploys, because correlation
 *    over time is the entire reason to send anything. Do not salt it with a
 *    per-request nonce, a timestamp, or a session id: that would send noise that
 *    looks like an identifier and detects nothing.
 *
 * 3. **It is one way in practice, not merely in intent.** A uuid carries roughly
 *    122 bits of entropy, so the pair behind a digest is not enumerable, and the
 *    `mindlight:phil:v1:` domain separator means the same hash cannot be replayed
 *    as a lookup key in any other context that happens to hash uuids.
 *
 * 4. **It has NO environment dependency, deliberately.** There is no secret to
 *    read, no flag to set, and nothing to leave unset. A pseudonym gated behind
 *    `Deno.env.get(...)` would silently return to sending nothing the moment the
 *    variable went missing in one project, which is precisely the failure this
 *    module was written to end, and it would do so with a green deploy. The only
 *    thing that can suppress the field is a genuinely missing identity, and that
 *    case is explicit below.
 *
 * 5. **A missing org id or user id yields NO pseudonym, not a hash of an empty
 *    string.** `undefined` here means the caller must omit the `metadata` field
 *    entirely rather than send a constant that would collapse every anonymous
 *    caller onto one shared "user". Every request builder that consumes this
 *    guards on presence and sets `body.metadata` only inside that guard, because
 *    `metadata: undefined` still serializes as a present key on some paths. See
 *    the header of `tests/anthropic-sampling-params.test.ts` for the incident that
 *    taught this repo the difference.
 *
 * WHERE IT MAY GO. The request BODY's `metadata` object and nowhere else. Not a
 * header, not a log line, not a telemetry column, not an error payload. A
 * pseudonym repeated into our own tables is a second identifier for the same
 * person with none of the access controls the real one has.
 */

/**
 * Domain separator prefixed to every digest input.
 *
 * `mindlight` scopes it to this product, `phil` to this use, and `v1` leaves room
 * to rotate the whole space later without ambiguity. Changing any part of this
 * string changes every pseudonym the product has ever emitted, which breaks the
 * provider-side correlation history it exists to create. Treat it as frozen; a
 * deliberate rotation is a `v2` alongside a written reason, never an edit here.
 */
export const PHIL_END_USER_PSEUDONYM_DOMAIN = 'mindlight:phil:v1' as const;

/** Lowercase hex, two characters per byte, no separators. */
function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, '0');
  }
  return out;
}

/** Trimmed value, or null when the input is absent or blank. */
function usable(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Derive the stable, opaque end-user pseudonym for one (org, user) pair.
 *
 * Returns `undefined` when either id is missing or blank. That is a real state
 * and not an error: an unauthenticated or half-resolved caller has no end user to
 * name, and the correct wire behavior is to omit `metadata` rather than to send a
 * shared placeholder. Callers must therefore treat the result as optional and set
 * the field only when it is present.
 *
 * Never throws. `crypto.subtle` is present on Deno and on every runtime this
 * repo's edge code targets; the digest itself cannot fail on a valid Uint8Array.
 */
export async function deriveEndUserPseudonym(
  nonprofitId: string | null | undefined,
  userId: string | null | undefined,
): Promise<string | undefined> {
  const org = usable(nonprofitId);
  const user = usable(userId);
  // Both halves required. Hashing a partial pair would map every user in one org
  // (or one user across all orgs) onto a single value, which reads as a genuine
  // identifier to the provider while correlating the wrong thing.
  if (org === null || user === null) return undefined;

  const input = `${PHIL_END_USER_PSEUDONYM_DOMAIN}:${org}:${user}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return toHex(digest);
}
