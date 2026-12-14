/**
 * Plaid credentials and the Supabase service client, in one place.
 *
 * Extracted so both plaid-api (authenticated user actions) and plaid-webhook
 * (Plaid's server-to-server POSTs, which carry no JWT) resolve configuration
 * identically instead of keeping private copies that drift.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getSupabaseAdminKey } from '../supabaseSecretKey.ts';

export interface PlaidConfig {
  clientId: string;
  secret: string;
  plaidEnv: string;
  baseUrl: string;
}

/**
 * Plaid credentials are 30-character lowercase hex. Checked here rather than
 * discovered at Plaid, because the failure mode this catches cost a full
 * diagnostic session on 2026-08-14.
 *
 * A nonprofit clicked "Connect Your Bank" and got:
 *
 *     Plaid Error: INVALID_FIELD - secret must be a properly formatted,
 *     non-empty string
 *
 * The guard below only tested for FALSY, so a secret carrying a trailing
 * newline or a stray space (the ordinary result of piping a value in, or
 * pasting one into a form field) passed straight through and was rejected at
 * Plaid. And because the message says "non-empty", the obvious reading is that
 * the secret is missing, which sends you looking at the secret store, where the
 * variable is plainly present. It is set, it is non-empty, and it is still
 * wrong.
 *
 * That is also why this is not "just trim it and move on". Trimming fixes the
 * whitespace case silently; the format check is what turns every OTHER bad
 * value (a client id pasted into the secret slot, a sandbox key while pointed
 * at production, a truncated paste) into a sentence that names the problem.
 */
// Plaid issues DIFFERENT shapes for the two values: a client id is 24 lowercase
// hex characters, a secret is 30. The first version of this check demanded 30
// for both, so a CORRECT production client id (24 chars) failed validation and
// every create-link-token returned 400 before ever reaching Plaid. Found
// 2026-08-17 probing the deployed function after a real connect attempt.
const PLAID_CLIENT_ID_SHAPE = /^[0-9a-f]{24}$/;
const PLAID_SECRET_SHAPE = /^[0-9a-f]{30}$/;

/** Describe a credential without ever revealing it. */
function describeShape(value: string): string {
  return `${value.length} characters${/\s/.test(value) ? ', contains whitespace' : ''}`;
}

export function getPlaidConfig(): PlaidConfig {
  // Trimmed on read. Every consumer of this function wants the credential, not
  // the formatting of however it was stored.
  const clientId = Deno.env.get('PLAID_CLIENT_ID')?.trim();
  const secret = Deno.env.get('PLAID_SECRET')?.trim();
  const plaidEnv = (Deno.env.get('PLAID_ENV') || 'sandbox').trim();

  if (!clientId || !secret) {
    throw new Error(
      'Plaid credentials not configured. Add PLAID_CLIENT_ID and PLAID_SECRET to Supabase secrets.',
    );
  }

  // The shape check reports the SHAPE, never the value: a length and whether it
  // held whitespace is enough to act on and safe to put in a log or an error
  // that reaches a browser.
  const malformed = [
    !PLAID_CLIENT_ID_SHAPE.test(clientId) ? `PLAID_CLIENT_ID (${describeShape(clientId)})` : null,
    !PLAID_SECRET_SHAPE.test(secret) ? `PLAID_SECRET (${describeShape(secret)})` : null,
  ].filter(Boolean);

  if (malformed.length > 0) {
    throw new Error(
      `Plaid credentials are set but malformed: ${malformed.join(', ')}. ` +
        'A Plaid client id is 24 lowercase hex characters and a secret is 30. ' +
        'Check for a trailing newline or a copied space, and confirm the value ' +
        `belongs to the ${plaidEnv} environment (Plaid issues a DIFFERENT secret per environment).`,
    );
  }

  const baseUrl =
    plaidEnv === 'production'
      ? 'https://production.plaid.com'
      : plaidEnv === 'development'
        ? 'https://development.plaid.com'
        : 'https://sandbox.plaid.com';

  return { clientId, secret, plaidEnv, baseUrl };
}

// deno-lint-ignore no-explicit-any
export function getSupabaseClient(): any {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', getSupabaseAdminKey());
}
