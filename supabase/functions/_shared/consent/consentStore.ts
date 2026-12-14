/**
 * Consent ledger I/O (Edge / Deno runtime).
 *
 * The single door between the pure decision engine and the database. Every send
 * path calls `resolveSendDecision`, which is the only reason a rule like "CASL
 * forbids this" can be true of the platform rather than true of one code path
 * somebody remembered to guard.
 *
 * FAILS CLOSED ON READ FAILURE, WITH ONE EXEMPTION. If the ledger or suppression
 * read errors, a commercial send is denied: the alternative is emailing someone
 * who withdrew consent because a query timed out, which is the exact harm the
 * table exists to prevent. Transactional mail is exempt, because a database blip
 * must not stop a password reset or a donation receipt.
 *
 * CURRENT STATE IS A PROJECTION. The ledger is append-only, so the live posture
 * for a recipient is the most recent row for (nonprofit_id, channel,
 * subject_hash). One indexed read, ordered descending, limit one.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

import { resolveJurisdiction } from '../jurisdiction/jurisdictionRegistry.ts';
// The type is declared in jurisdictionTypes.ts. The registry imports it too and
// never re-exports it, so asking the registry for it resolved to nothing and
// broke the typecheck of every function that reaches consentStore: send-email,
// sms-gateway and unsubscribe, three failures from this one line.
import type { JurisdictionProfile } from '../jurisdiction/jurisdictionTypes.ts';
import { evaluateConsent } from './consentDecision.ts';
import { hashSubject } from './unsubscribeToken.ts';
import {
  NO_CONSENT_RECORD,
  type ConsentChannel,
  type ConsentDecision,
  type ConsentRecord,
  type ConsentSource,
  type ConsentState,
  type ImpliedConsentBasis,
  type MessageClass,
} from './consentTypes.ts';

/**
 * Load the organization's jurisdiction profile.
 *
 * Read path is coalesce(jurisdiction_code, country, 'US'). The fallback chain is
 * load-bearing: rows created before the jurisdiction spine have a NULL
 * jurisdiction_code but a populated `country`, and the current fleet is entirely
 * US registered, so no backfill is needed for the resolution to be correct.
 */
export async function loadOrgJurisdiction(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<JurisdictionProfile> {
  const { data, error } = await client
    .from('nonprofits')
    .select('jurisdiction_code, country')
    .eq('id', nonprofitId)
    .maybeSingle();

  if (error || !data) return resolveJurisdiction('US');
  const row = data as { jurisdiction_code?: string | null; country?: string | null };
  return resolveJurisdiction(row.jurisdiction_code ?? row.country ?? 'US');
}

/** The live consent posture for one recipient, or NO_CONSENT_RECORD. */
export async function loadConsentRecord(
  client: SupabaseClient,
  nonprofitId: string,
  channel: ConsentChannel,
  subjectHash: string,
): Promise<{ record: ConsentRecord; readFailed: boolean }> {
  const { data, error } = await client
    .from('communication_consent')
    .select('state, basis, established_at, implied_from, withdrawn_at')
    .eq('nonprofit_id', nonprofitId)
    .eq('channel', channel)
    .eq('subject_hash', subjectHash)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return { record: NO_CONSENT_RECORD, readFailed: true };
  if (!data) return { record: NO_CONSENT_RECORD, readFailed: false };

  const row = data as {
    state: string;
    basis: string | null;
    established_at: string | null;
    implied_from: string | null;
    withdrawn_at: string | null;
  };

  return {
    record: {
      state: row.state as ConsentState,
      basis: row.basis,
      establishedAt: row.established_at,
      impliedFrom: (row.implied_from as ImpliedConsentBasis | null) ?? null,
      withdrawnAt: row.withdrawn_at,
    },
    readFailed: false,
  };
}

/** Whether the recipient sits on the org's live suppression list. */
export async function isSuppressed(
  client: SupabaseClient,
  nonprofitId: string,
  channel: ConsentChannel,
  subjectHash: string,
): Promise<{ suppressed: boolean; readFailed: boolean }> {
  const { data, error } = await client
    .from('communication_suppression')
    .select('id')
    .eq('nonprofit_id', nonprofitId)
    .eq('channel', channel)
    .eq('subject_hash', subjectHash)
    .is('deleted_at', null)
    .limit(1);

  if (error) return { suppressed: false, readFailed: true };
  return { suppressed: Array.isArray(data) && data.length > 0, readFailed: false };
}

export interface ConsentEventInput {
  readonly nonprofitId: string;
  readonly channel: ConsentChannel;
  /** Plaintext identity. Hashed here; stored only when `storePlaintext` is true. */
  readonly subject: string;
  readonly state: ConsentState;
  readonly source: ConsentSource;
  readonly basis?: string | null;
  readonly impliedFrom?: ImpliedConsentBasis | null;
  readonly establishedAt?: string | null;
  readonly jurisdictionCode?: string | null;
  readonly consentRegime?: string | null;
  readonly evidence?: Record<string, unknown>;
  readonly recordedBy?: string | null;
  /**
   * Write the plaintext address alongside the hash. TRUE only where the
   * organization already holds the address (its own imports, its own forms).
   * The public unsubscribe path must leave this false; it never sees plaintext.
   */
  readonly storePlaintext?: boolean;
}

/** Append one consent event. Returns the subject hash it keyed on. */
export async function recordConsentEvent(
  client: SupabaseClient,
  input: ConsentEventInput,
): Promise<{ subjectHash: string; error: string | null }> {
  const subjectHash = await hashSubject(input.nonprofitId, input.channel, input.subject);
  const { error } = await client.from('communication_consent').insert({
    nonprofit_id: input.nonprofitId,
    channel: input.channel,
    subject_hash: subjectHash,
    subject_email:
      input.storePlaintext === true && input.channel === 'email'
        ? input.subject.trim().toLowerCase()
        : null,
    state: input.state,
    basis: input.basis ?? null,
    source: input.source,
    implied_from: input.impliedFrom ?? null,
    established_at: input.establishedAt ?? null,
    withdrawn_at: input.state === 'withdrawn' ? new Date().toISOString() : null,
    jurisdiction_code: input.jurisdictionCode ?? null,
    consent_regime: input.consentRegime ?? null,
    evidence: input.evidence ?? {},
    recorded_by: input.recordedBy ?? null,
  });
  return { subjectHash, error: error ? error.message : null };
}

/**
 * Append a withdrawal keyed by a hash we already hold, with no plaintext.
 * This is the shape the public unsubscribe path needs: it verified a token, so
 * it knows the hash and the org, and it deliberately never learns the address.
 */
export async function recordWithdrawalByHash(
  client: SupabaseClient,
  input: {
    nonprofitId: string;
    channel: ConsentChannel;
    subjectHash: string;
    source: ConsentSource;
    reason: string;
    jurisdictionCode?: string | null;
    consentRegime?: string | null;
    evidence?: Record<string, unknown>;
  },
): Promise<{ error: string | null }> {
  const now = new Date().toISOString();

  const ledger = await client.from('communication_consent').insert({
    nonprofit_id: input.nonprofitId,
    channel: input.channel,
    subject_hash: input.subjectHash,
    subject_email: null,
    state: 'withdrawn',
    basis: null,
    source: input.source,
    withdrawn_at: now,
    jurisdiction_code: input.jurisdictionCode ?? null,
    consent_regime: input.consentRegime ?? null,
    evidence: input.evidence ?? {},
  });
  if (ledger.error) return { error: ledger.error.message };

  // Idempotent: clicking the same link twice must not error. The unique index is
  // on (nonprofit_id, channel, subject_hash), so an upsert collapses repeats.
  const suppression = await client.from('communication_suppression').upsert(
    {
      nonprofit_id: input.nonprofitId,
      channel: input.channel,
      subject_hash: input.subjectHash,
      reason: input.reason,
      source: input.source,
      deleted_at: null,
    },
    { onConflict: 'nonprofit_id,channel,subject_hash' },
  );
  return { error: suppression.error ? suppression.error.message : null };
}

export interface SendDecisionInput {
  readonly nonprofitId: string;
  readonly channel: ConsentChannel;
  readonly subject: string;
  readonly messageClass: MessageClass;
  readonly now?: Date;
  /** Pass a preloaded profile to avoid one query per recipient in a bulk send. */
  readonly profile?: JurisdictionProfile;
}

/**
 * The one call the send path makes. Resolves jurisdiction, loads consent and
 * suppression, and returns the decision plus the obligations that ride with it.
 */
export async function resolveSendDecision(
  client: SupabaseClient,
  input: SendDecisionInput,
): Promise<{ decision: ConsentDecision; profile: JurisdictionProfile; subjectHash: string }> {
  const profile = input.profile ?? (await loadOrgJurisdiction(client, input.nonprofitId));
  const subjectHash = await hashSubject(input.nonprofitId, input.channel, input.subject);

  const [consent, suppression] = await Promise.all([
    loadConsentRecord(client, input.nonprofitId, input.channel, subjectHash),
    isSuppressed(client, input.nonprofitId, input.channel, subjectHash),
  ]);

  // Fail closed for commercial mail when we could not read the ledger. A
  // transactional message is exempt: a query blip must not stop a receipt.
  const readFailed = consent.readFailed || suppression.readFailed;
  if (readFailed && input.messageClass === 'commercial') {
    return {
      profile,
      subjectHash,
      decision: {
        allowed: false,
        code: 'denied_suppressed',
        reason:
          'Consent state could not be read for this recipient, so the send is held. This fails closed on purpose rather than risking a message to someone who opted out.',
        requiresUnsubscribeLink: true,
        requiresPhysicalAddress: profile.comms.requiresPhysicalAddress,
        honorDeadlineDays: profile.comms.unsubscribeHonorDays,
        regime: profile.comms.regime,
        law: profile.comms.law,
      },
    };
  }

  return {
    profile,
    subjectHash,
    decision: evaluateConsent({
      profile,
      record: consent.record,
      messageClass: input.messageClass,
      suppressed: suppression.suppressed,
      now: input.now ?? new Date(),
    }),
  };
}
