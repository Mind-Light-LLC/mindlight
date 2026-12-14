/**
 * Legal assent API — records that a person affirmatively accepted the Terms and
 * the Privacy Policy, and which version of each.
 *
 * Writes to `public.legal_assents`, which grants `authenticated` INSERT and
 * SELECT only. There is no update or delete path from the browser by
 * construction, so a recorded acceptance cannot be revised after the fact.
 * The RLS insert policy pins `user_id` to `auth.uid()`, so a caller can only
 * ever write their own acceptance regardless of what this module sends.
 *
 * Called immediately after the session exists (the OTP verify), never before:
 * the row references `auth.users`, so there is no user to attribute the
 * acceptance to until verification succeeds. The checkbox is the affirmative
 * act; this is the record of it.
 */

import api from '@api/client';
import {
  LEGAL_PRIVACY_VERSION,
  LEGAL_TERMS_VERSION,
  type LegalDocument,
} from '@lib/legal/legalVersions';

export interface LegalAssentRow {
  document: LegalDocument;
  version: string;
  accepted_at: string;
}

export const legalAssentApi = {
  /**
   * Record acceptance of both documents for the signed-in user.
   *
   * `context` names the surface the person was standing on ("create-account",
   * "onboarding-chain") so a later reader can tell which flow produced the row.
   * It is evidence about context and never an input to an authorization
   * decision.
   *
   * Deliberately non-throwing and non-blocking for the caller: a failure here
   * must not strand someone mid-signup with a verified session and no way
   * forward. The error is returned so the caller can report it, and the caller
   * is expected to continue. That is a real tradeoff and it is the right way
   * round, because the alternative trades a recoverable evidence gap for an
   * unrecoverable signup failure.
   */
  recordSignupAssent: async (userId: string, context: string): Promise<{ error: Error | null }> => {
    const { error } = await api.supabase.from('legal_assents').insert([
      {
        user_id: userId,
        document: 'terms',
        version: LEGAL_TERMS_VERSION,
        context,
      },
      {
        user_id: userId,
        document: 'privacy',
        version: LEGAL_PRIVACY_VERSION,
        context,
      },
    ]);

    return { error: error ? new Error(error.message) : null };
  },

  /**
   * Every acceptance this user has recorded, newest first. Reads only the
   * caller's own rows; the select policy enforces that, not this query.
   */
  listMyAssents: async (): Promise<{ data: LegalAssentRow[]; error: Error | null }> => {
    const { data, error } = await api.supabase
      .from('legal_assents')
      .select('document, version, accepted_at')
      .order('accepted_at', { ascending: false });

    return {
      data: (data ?? []) as LegalAssentRow[],
      error: error ? new Error(error.message) : null,
    };
  },
};
