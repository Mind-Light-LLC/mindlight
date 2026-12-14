/**
 * Route 3 of the affiliation verification menu: mail a one-time code to the
 * address the ORGANIZATION publishes, not to the address the caller typed.
 *
 * WHY THIS SHAPE. The old signup gate asked "is your email on the org's website
 * domain". That is the one check a Gmail-using Executive Director can never pass,
 * and it refused essentially every real signup. Mailing a code to the org's own
 * published address proves the same underlying thing the domain check was
 * proxying for -- access to the organization's inbox -- without requiring the
 * person to hold a mailbox at that domain.
 *
 * WHAT THIS MODULE IS NOT. It mints and checks evidence. It never promotes
 * anybody. Promotion to Tier 1 is a separate service-role write in the caller,
 * which re-checks for an existing active administrator first. Keeping those apart
 * is deliberate. Callers treat a successful verdict as ownership evidence, so
 * the destination and the acknowledged consumption are authority boundaries.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

const CODE_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
/** One challenge per (org, user) per this window, so minting is not a guess oracle. */
const MINT_COOLDOWN_SECONDS = 60;

/**
 * Six digits, and the bound is stated rather than assumed. A guesser must already
 * hold an active nonprofit_team row on the org (assertNonprofitMembership runs
 * before any of this), and then faces 5 attempts per challenge, one challenge per
 * minute, against 10^6. That is ~300 guesses an hour, or a ~0.03% chance after a
 * full hour of sustained attack, and every mint leaves a row. Six digits is what
 * a person can retype off a phone; widening it would trade real usability for a
 * margin the attempt and cooldown limits already provide.
 */
function generateCode(): string {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return String(b[0] % 1_000_000).padStart(6, '0');
}

/** New challenges bind the full destination. Legacy code-only hashes are not accepted. */
export async function hashCode(code: string, destination?: string): Promise<string> {
  const preimage =
    destination === undefined
      ? code.trim()
      : JSON.stringify(['org-affiliation-v2', destination.trim().toLowerCase(), code.trim()]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(preimage));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * "director@theirorg.org" -> "d*******@theirorg.org". Shown so the person knows
 * WHICH inbox to open, without us republishing the full address into a client
 * that a Tier 0 member of any org can call.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '****';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const head = local.slice(0, 1);
  return `${head}${'*'.repeat(Math.max(local.length - 1, 1))}@${domain}`;
}

export function emailDomain(email: string): string {
  const at = email.lastIndexOf('@');
  return at > 0 ? email.slice(at + 1).toLowerCase() : '';
}

export type ChallengeMintResult =
  | { ok: true; code: string; sendTo: string; masked: string; domain: string; expiresAt: string }
  | { ok: false; code: 'no_published_address' | 'cooldown' | 'store_failed'; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasUnreviewedContact(row: Record<string, unknown>): boolean {
  const source = typeof row.source === 'string' ? row.source.trim().toLowerCase() : '';
  if (['scout_provisional', 'claim_provisional', 'create_account_pending'].includes(source))
    return true;
  const sources = row.data_sources;
  if (sources == null) return false;
  if (!isRecord(sources)) return true;
  if (sources.contact_email === 'signup_form') return true;
  return ['scout_proposal', 'claim_proposal'].some((key) => {
    if (!Object.prototype.hasOwnProperty.call(sources, key)) return false;
    const proposal = sources[key];
    return !isRecord(proposal) || proposal.reviewed !== true;
  });
}

/**
 * Where a code may be sent. Deliberately NOT caller-supplied: the whole proof is
 * that we chose the destination from the organization's own public record. A
 * caller-supplied address would verify nothing at all.
 */
export async function resolveVerificationAddress(
  supabase: SupabaseClient,
  nonprofitId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('nonprofits')
    .select('contact_email, source, data_sources')
    .eq('id', nonprofitId)
    .maybeSingle();
  if (error) throw new Error(`Verification contact lookup failed: ${error.message}`);
  if (data === null) return null;
  if (!isRecord(data)) throw new Error('Verification contact lookup returned malformed data.');
  if (hasUnreviewedContact(data)) return null;
  const onFile = typeof data.contact_email === 'string' ? data.contact_email.trim() : '';
  return /^[^\s@]+@[^\s@]+$/.test(onFile) ? onFile.toLowerCase() : null;
}

/** Mint a challenge, or say why not. Does not send: the caller owns delivery. */
export async function mintChallenge(
  supabase: SupabaseClient,
  input: { nonprofitId: string; userId: string; now: Date },
): Promise<ChallengeMintResult> {
  const sendTo = await resolveVerificationAddress(supabase, input.nonprofitId);
  if (!sendTo) {
    return {
      ok: false,
      code: 'no_published_address',
      message:
        'We could not find a published contact address for this organization, so we cannot mail a code to it.',
    };
  }

  const cooldownFrom = new Date(input.now.getTime() - MINT_COOLDOWN_SECONDS * 1000).toISOString();
  const { data: recent, error: recentError } = await supabase
    .from('org_affiliation_challenges')
    .select('id')
    .eq('nonprofit_id', input.nonprofitId)
    .eq('user_id', input.userId)
    .gte('created_at', cooldownFrom)
    .limit(1);
  if (recentError) throw new Error(`Verification cooldown lookup failed: ${recentError.message}`);
  if (!Array.isArray(recent))
    throw new Error('Verification cooldown lookup returned malformed data.');
  if (recent.length) {
    return {
      ok: false,
      code: 'cooldown',
      message: 'A code was just sent. Wait a minute before requesting another.',
    };
  }

  const code = generateCode();
  const expiresAt = new Date(input.now.getTime() + CODE_TTL_MINUTES * 60_000).toISOString();
  const { data: stored, error } = await supabase
    .from('org_affiliation_challenges')
    .insert({
      nonprofit_id: input.nonprofitId,
      user_id: input.userId,
      code_hash: await hashCode(code, sendTo),
      sent_to_masked: maskEmail(sendTo),
      sent_to_domain: emailDomain(sendTo),
      expires_at: expiresAt,
    })
    .select('id')
    .single();
  if (error || !isRecord(stored) || typeof stored.id !== 'string' || !stored.id) {
    return { ok: false, code: 'store_failed', message: 'Could not start verification.' };
  }

  return {
    ok: true,
    code,
    sendTo,
    masked: maskEmail(sendTo),
    domain: emailDomain(sendTo),
    expiresAt,
  };
}

export type ChallengeVerdict =
  | { ok: true }
  | { ok: false; code: 'no_challenge' | 'expired' | 'exhausted' | 'wrong_code'; message: string };

/**
 * Check a submitted code against the newest live challenge for this pair.
 *
 * Every evaluated guess requires an acknowledged attempt. Success consumes the
 * same row atomically, so concurrent confirmations cannot both succeed.
 */
export async function confirmChallenge(
  supabase: SupabaseClient,
  input: { nonprofitId: string; userId: string; code: string; now: Date },
): Promise<ChallengeVerdict> {
  const { data: rows, error: lookupError } = await supabase
    .from('org_affiliation_challenges')
    .select('id, code_hash, attempts, expires_at, consumed_at')
    .eq('nonprofit_id', input.nonprofitId)
    .eq('user_id', input.userId)
    .is('consumed_at', null)
    .order('created_at', { ascending: false })
    .limit(1);

  if (lookupError) throw new Error(`Verification challenge lookup failed: ${lookupError.message}`);
  if (!Array.isArray(rows))
    throw new Error('Verification challenge lookup returned malformed data.');
  const row: unknown = rows[0];
  if (!row) {
    return { ok: false, code: 'no_challenge', message: 'Request a new code.' };
  }
  if (
    !isRecord(row) ||
    typeof row.id !== 'string' ||
    !row.id ||
    typeof row.code_hash !== 'string' ||
    typeof row.expires_at !== 'string' ||
    !Number.isFinite(Date.parse(row.expires_at)) ||
    typeof row.attempts !== 'number' ||
    !Number.isInteger(row.attempts) ||
    row.attempts < 0 ||
    row.consumed_at !== null
  ) {
    throw new Error('Verification challenge lookup returned malformed data.');
  }
  if (Date.parse(row.expires_at) <= input.now.getTime()) {
    return { ok: false, code: 'expired', message: 'That code expired. Request a new one.' };
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    return { ok: false, code: 'exhausted', message: 'Too many attempts. Request a new code.' };
  }

  const sendTo = await resolveVerificationAddress(supabase, input.nonprofitId);
  if (!sendTo) {
    return {
      ok: false,
      code: 'no_challenge',
      message: 'The published contact is unavailable. Request a new code once it is confirmed.',
    };
  }
  const matches = (await hashCode(input.code, sendTo)) === row.code_hash;
  const attempts = row.attempts + 1;
  const patch = matches ? { attempts, consumed_at: input.now.toISOString() } : { attempts };
  const { data: acknowledged, error: writeError } = await supabase
    .from('org_affiliation_challenges')
    .update(patch)
    .eq('id', row.id)
    .eq('nonprofit_id', input.nonprofitId)
    .eq('user_id', input.userId)
    .eq('attempts', row.attempts)
    .is('consumed_at', null)
    .select('id, attempts, consumed_at')
    .maybeSingle();
  if (writeError) throw new Error(`Verification challenge update failed: ${writeError.message}`);
  if (acknowledged === null) {
    return {
      ok: false,
      code: 'no_challenge',
      message: 'That challenge changed. Request a new code.',
    };
  }
  if (
    !isRecord(acknowledged) ||
    acknowledged.id !== row.id ||
    acknowledged.attempts !== attempts ||
    (matches
      ? typeof acknowledged.consumed_at !== 'string' ||
        Date.parse(acknowledged.consumed_at) !== input.now.getTime()
      : acknowledged.consumed_at !== null)
  ) {
    throw new Error('Verification challenge update returned an invalid acknowledgement.');
  }
  return matches
    ? { ok: true }
    : { ok: false, code: 'wrong_code', message: 'That code is not right.' };
}
