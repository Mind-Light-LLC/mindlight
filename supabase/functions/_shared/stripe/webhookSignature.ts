// Which Stripe endpoint signed this delivery. Stripe sends events about a
// connected account (account.updated when a nonprofit finishes onboarding)
// ONLY to a Connect endpoint, and that endpoint has its own signing secret.
// One function serves both endpoints, so the signature is tried against the
// platform secret (STRIPE_WEBHOOK_SECRET) and then the Connect secret
// (STRIPE_CONNECT_WEBHOOK_SECRET). Either one passing authenticates the body;
// the caller still decides what a Connect-signed event may do.
//
// Pure apart from the injected verifier, so the ordering and the fail-closed
// rules are unit-tested without a Stripe key.

export type WebhookSource = 'platform' | 'connect';

export interface SigningSecrets {
  platform: string | null;
  connect: string | null;
}

/** constructEventAsync, injected. Throws when the signature does not match. */
export type VerifyFn = (rawBody: string, signature: string, secret: string) => Promise<unknown>;

export type VerifyOutcome =
  | { ok: true; event: unknown; source: WebhookSource }
  | { ok: false; reason: 'missing_signature' | 'invalid_signature' | 'no_secret' };

export function readSigningSecrets(env: (name: string) => string | undefined): SigningSecrets {
  const clean = (v: string | undefined) => (v && v.trim().length > 0 ? v.trim() : null);
  return {
    platform: clean(env('STRIPE_WEBHOOK_SECRET')),
    connect: clean(env('STRIPE_CONNECT_WEBHOOK_SECRET')),
  };
}

export async function verifyWebhookSignature(
  verify: VerifyFn,
  rawBody: string,
  signature: string | null,
  secrets: SigningSecrets,
): Promise<VerifyOutcome> {
  const candidates: Array<[WebhookSource, string]> = [];
  if (secrets.platform) candidates.push(['platform', secrets.platform]);
  if (secrets.connect) candidates.push(['connect', secrets.connect]);
  if (candidates.length === 0) return { ok: false, reason: 'no_secret' };
  if (!signature) return { ok: false, reason: 'missing_signature' };

  for (const [source, secret] of candidates) {
    try {
      const event = await verify(rawBody, signature, secret);
      return { ok: true, event, source };
    } catch {
      // Try the next endpoint's secret; only all failing is a refusal.
    }
  }
  return { ok: false, reason: 'invalid_signature' };
}

/**
 * Events a Connect delivery may act on. A connected account is a third party:
 * its own charges and payment intents can carry any metadata it likes,
 * nonprofit_id included, so recording them would let one account write gifts
 * into another organization's books. Only the account lifecycle is trusted.
 */
const CONNECT_EVENT_ALLOWLIST = new Set(['account.updated']);

export function isConnectEventAllowed(eventType: string): boolean {
  return CONNECT_EVENT_ALLOWLIST.has(eventType);
}

/** A delivery is about a connected account when Stripe stamps `account` on it. */
export function connectedAccountOf(event: { account?: unknown }): string | null {
  return typeof event.account === 'string' && event.account.length > 0 ? event.account : null;
}
