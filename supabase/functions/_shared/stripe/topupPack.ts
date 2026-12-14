// One-time organization Phil usage top-up packs ($20, $50, $100).
//
// Shared by `stripe-webhook` (`checkout.session.completed`) and `stripe-api`
// (`topup-checkout` and `confirm-topup-checkout`) so both writers enforce the
// exact same validation and call the idempotent `apply_nonprofit_ai_topup_pack`
// RPC keyed by `stripe_checkout_session_id`. Pure helpers + injected RPC writer.
// No `any`. No em dashes.

import type { CheckoutSessionLike } from './subscriptionUpgrade.ts';

export type TopupPackUsd = 20 | 50 | 100;

export const TOPUP_LOOKUP_KEYS: Readonly<Record<TopupPackUsd, string>> = {
  20: 'topup_20',
  50: 'topup_50',
  100: 'topup_100',
};

export const TOPUP_TOKENS_BY_USD: Readonly<Record<TopupPackUsd, number>> = {
  20: 3_000_000,
  50: 7_500_000,
  100: 15_000_000,
};

export function parseTopupPackUsd(raw: unknown): TopupPackUsd | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (n === 20 || n === 50 || n === 100) return n;
  return null;
}

export interface ConfirmableTopupPack {
  nonprofitId: string;
  checkoutSessionId: string;
  packUsd: TopupPackUsd;
  purchasedBy: string | null;
}

export type ConfirmableTopupOutcome =
  | { ok: true; topup: ConfirmableTopupPack }
  | {
      ok: false;
      reason:
        | 'not_payment'
        | 'not_complete'
        | 'not_paid'
        | 'not_topup'
        | 'no_session_id'
        | 'no_org'
        | 'invalid_pack';
    };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readConfirmableTopup(
  session: CheckoutSessionLike & { id?: string | null },
): ConfirmableTopupOutcome {
  if (session.mode !== 'payment') return { ok: false, reason: 'not_payment' };
  if (session.status !== 'complete') return { ok: false, reason: 'not_complete' };
  if (session.payment_status !== 'paid') return { ok: false, reason: 'not_paid' };

  const metadata = session.metadata ?? {};
  if (metadata.payment_kind !== 'org_usage_topup') return { ok: false, reason: 'not_topup' };

  const checkoutSessionId = typeof session.id === 'string' ? session.id.trim() : '';
  if (!checkoutSessionId) return { ok: false, reason: 'no_session_id' };

  const nonprofitId = typeof metadata.nonprofit_id === 'string' ? metadata.nonprofit_id.trim() : '';
  if (!nonprofitId) return { ok: false, reason: 'no_org' };

  const packUsd = parseTopupPackUsd(metadata.pack_usd);
  if (!packUsd) return { ok: false, reason: 'invalid_pack' };

  const rawActor = typeof metadata.purchased_by === 'string' ? metadata.purchased_by.trim() : '';
  const purchasedBy = UUID_RE.test(rawActor) ? rawActor : null;

  return {
    ok: true,
    topup: {
      nonprofitId,
      checkoutSessionId,
      packUsd,
      purchasedBy,
    },
  };
}

export interface TopupRpcClient {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data?: unknown; error: { message: string } | null }>;
}

export async function applyTopupPack(
  client: TopupRpcClient,
  topup: ConfirmableTopupPack,
): Promise<void> {
  const { error } = await client.rpc('apply_nonprofit_ai_topup_pack', {
    p_nonprofit_id: topup.nonprofitId,
    p_checkout_session_id: topup.checkoutSessionId,
    p_pack_usd: topup.packUsd,
    p_purchased_by: topup.purchasedBy,
  });
  if (error) {
    throw new Error(`organization usage top-up fulfillment failed: ${error.message}`);
  }
}
