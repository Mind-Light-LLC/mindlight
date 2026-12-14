import { useCallback, useState } from 'react';
import type { EnterpriseIdentityProvider } from '@lib/auth/enterpriseIdentity';

import { SSO_LOOKUP_TIMEOUT_MS, withEntryTimeout } from './entryTimeout';

/**
 * The enterprise SAML branch of the login form.
 *
 * Kept out of LoginPage because the interesting part is not the redirect, it is the
 * three-way decision about what to do when the redirect does not happen, and that
 * decision is worth reading and testing on its own.
 */

export interface SsoDomainProbe {
  ssoAvailable: boolean;
  ssoRequired: boolean;
  providerKind: EnterpriseIdentityProvider | null;
}

export interface SsoEntryDeps {
  lookupSsoDomain: (email: string) => Promise<SsoDomainProbe>;
  signInWithSso: (
    email: string,
    options?: { redirectPath?: string },
  ) => Promise<{ error?: { message?: string } | null; friendlyError?: string } | null>;
}

export interface SsoEntryDecision {
  /**
   * True means SSO owns this submission and the caller must NOT fall through to
   * the email-code path. It is true both when the browser is leaving for the IdP
   * and when the handoff failed for a domain that requires SSO.
   */
  handled: boolean;
  /** Set only when `handled` is true and the user is going nowhere. */
  error?: string;
}

const NOT_HANDLED: SsoEntryDecision = { handled: false };

const HANDOFF_FAILED =
  'We could not reach your organisation’s sign-in provider. Your organisation requires single sign-on, so please try again in a moment or contact your IT administrator.';

/**
 * Decide whether an email address enters through its organisation's identity provider.
 *
 * Three outcomes, and the third is the one that matters:
 *
 *  1. The domain has no registered IdP -> not handled, the caller sends an email code.
 *  2. The domain has one -> hand off. `signInWithSso` navigates away, so nothing after
 *     it runs in practice; `handled` is returned for the case where it does not.
 *  3. The domain has one AND requires SSO, and the handoff FAILED -> handled, with an
 *     error. **Falling through to the email code here would be a bypass of exactly the
 *     control `require_sso` exists to impose**, performed by our own client. The server
 *     hooks are what actually bind (GoTrue owns the grant endpoints), so this is not the
 *     enforcement point; it is the difference between a UI that respects the policy and
 *     one that quietly routes around it and leaves the refusal to a later, worse error.
 *
 * A probe that throws is outcome 1, deliberately. `lookupSsoDomainAuth` already fails
 * open to "no SSO" for the same reason: a lookup outage must degrade to the normal form
 * rather than lock every user out of a product whose SSO is not configured.
 */
export function useSsoEntry({ lookupSsoDomain, signInWithSso }: SsoEntryDeps) {
  // Keyed by the email it was probed for, rather than cleared on every keystroke.
  // A hint that outlives the address it describes is how a form ends up promising
  // one door and opening another, and keying it makes that unrepresentable.
  const [ssoHint, setSsoHint] = useState<{ email: string; probe: SsoDomainProbe } | null>(null);

  /**
   * Probe ahead of submission so the button can say where it is about to send you.
   * Silent on failure: this only decides a label, and the submit path probes again.
   */
  const probeSsoDomain = useCallback(
    async (email: string) => {
      const normalized = email.trim().toLowerCase();
      if (!normalized) return;
      try {
        const probe = await withEntryTimeout(lookupSsoDomain(normalized), SSO_LOOKUP_TIMEOUT_MS);
        if (probe) setSsoHint({ email: normalized, probe });
      } catch {
        /* label stays as it was */
      }
    },
    [lookupSsoDomain],
  );

  /** True only when the hint describes the address currently in the field. */
  const ssoOfferedFor = useCallback(
    (email: string) =>
      Boolean(
        ssoHint && ssoHint.email === email.trim().toLowerCase() && ssoHint.probe.ssoAvailable,
      ),
    [ssoHint],
  );

  const ssoHintFor = useCallback(
    (email: string): SsoDomainProbe | null =>
      ssoHint && ssoHint.email === email.trim().toLowerCase() ? ssoHint.probe : null,
    [ssoHint],
  );

  const resolveSsoEntry = useCallback(
    async (email: string, options?: { redirectPath?: string }): Promise<SsoEntryDecision> => {
      let probe: SsoDomainProbe;
      try {
        // A probe that never answers is treated like one that threw: no SSO.
        probe = await withEntryTimeout(lookupSsoDomain(email), SSO_LOOKUP_TIMEOUT_MS);
      } catch {
        return NOT_HANDLED;
      }

      if (!probe?.ssoAvailable) return NOT_HANDLED;

      try {
        const result = await signInWithSso(email, options);
        if (result?.error) {
          return probe.ssoRequired
            ? { handled: true, error: result.friendlyError || HANDOFF_FAILED }
            : NOT_HANDLED;
        }
        return { handled: true };
      } catch (err) {
        if (!probe.ssoRequired) return NOT_HANDLED;
        return {
          handled: true,
          error: err instanceof Error && err.message ? err.message : HANDOFF_FAILED,
        };
      }
    },
    [lookupSsoDomain, signInWithSso],
  );

  return { resolveSsoEntry, probeSsoDomain, ssoOfferedFor, ssoHintFor };
}
