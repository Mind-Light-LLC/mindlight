/**
 * Plaid Item lifecycle: what happens when a bank is linked, re-linked, and
 * disconnected. Shared by plaid-api (the path the UI calls) and PlaidAdapter
 * (the path connector disconnect calls), because the two had drifted and only
 * one of them can be right.
 *
 * Closes three gaps against Plaid's own production readiness checklist:
 *
 *  1. USER OFFBOARDING. `/item/remove` was never called anywhere. Disconnecting
 *     only flipped our own rows, so the Item stayed live on Plaid's side: we
 *     kept being billed for it, and the bank connection was never actually
 *     severed. The second half of that is a privacy problem, not a cost one.
 *  2. DUPLICATE ITEMS. Nothing checked whether an org had already linked the
 *     same bank. Plaid bills per Item, so a second link to the same institution
 *     is a second bill plus double-counted balances.
 *  3. CONSENTED PRODUCTS. Link tokens request only the products we pull
 *     (`auth`, `transactions`). `investments` and `liabilities` are not
 *     consented up front. Adding either later requires a new Link session.
 */
import { fetchNoRedirect } from '../ssrfGuard.ts';

/** Products we actively pull today. Balance rides along with these. */
export const LINK_PRODUCTS = ['auth', 'transactions'] as const;

/**
 * Extra products consented at link time. Empty on purpose: investments and
 * liabilities are not part of the current Link consent.
 */
export const ADDITIONAL_CONSENTED_PRODUCTS = [] as const;

/**
 * After a successful `/item/remove`, the stored access token is cleared.
 * A failed remove keeps the ciphertext so a retry can still call Plaid.
 */
export function plaidConnectionPatchAfterRemove(removed: boolean): {
  status: 'revoked';
  access_token?: null;
} {
  return removed ? { status: 'revoked', access_token: null } : { status: 'revoked' };
}

export interface PlaidCreds {
  clientId: string;
  secret: string;
  baseUrl: string;
}

/** The shape we compare when deciding whether two Items are the same bank. */
export interface AccountFingerprint {
  /** Last 2-4 digits Plaid exposes. Null for accounts that have none. */
  mask: string | null;
  type: string | null;
  subtype: string | null;
}

export interface ItemFingerprint {
  institutionId: string | null;
  accounts: AccountFingerprint[];
}

export interface ExistingItem extends ItemFingerprint {
  connectionId: string;
  institutionName: string | null;
}

function sameAccount(a: AccountFingerprint, b: AccountFingerprint): boolean {
  // A mask is the only stable per-account identifier across two separate Items;
  // account_id is Item-scoped and always differs. Without a mask on both sides
  // there is nothing trustworthy to compare, so we do not guess.
  if (!a.mask || !b.mask) return false;
  return a.mask === b.mask && a.type === b.type && a.subtype === b.subtype;
}

/**
 * The existing connection this new Item duplicates, or null.
 *
 * Requires the same institution AND at least one account matching on mask,
 * type and subtype. Institution alone is too loose: an org can legitimately
 * hold a second, genuinely different account at the same bank, and blocking
 * that would be worse than the duplicate it prevents.
 */
export function findDuplicateItem(
  incoming: ItemFingerprint,
  existing: readonly ExistingItem[],
): ExistingItem | null {
  if (!incoming.institutionId) return null;

  for (const candidate of existing) {
    if (candidate.institutionId !== incoming.institutionId) continue;
    const overlaps = incoming.accounts.some((a) =>
      candidate.accounts.some((b) => sameAccount(a, b)),
    );
    if (overlaps) return candidate;
  }
  return null;
}

/** Map a raw `/accounts/get` response onto the comparison shape. */
export function fingerprintAccounts(rawAccounts: unknown): AccountFingerprint[] {
  if (!Array.isArray(rawAccounts)) return [];
  return rawAccounts.map((raw) => {
    const a = (raw ?? {}) as Record<string, unknown>;
    return {
      mask: typeof a.mask === 'string' ? a.mask : null,
      type: typeof a.type === 'string' ? a.type : null,
      subtype: typeof a.subtype === 'string' ? a.subtype : null,
    };
  });
}

export interface RemoveItemResult {
  removed: boolean;
  /** Stated plainly when Plaid refused, so the caller can surface it. */
  reason: string | null;
}

/**
 * Invalidate an access token and delete the Item at Plaid.
 *
 * Deliberately tolerant: an Item that Plaid has already forgotten returns an
 * error, and treating that as a failure would block a user from disconnecting.
 * The goal is that the Item is gone, not that this specific call succeeded.
 */
export async function removeItem(
  creds: PlaidCreds,
  accessToken: string,
): Promise<RemoveItemResult> {
  try {
    const resp = await fetchNoRedirect(`${creds.baseUrl}/item/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: creds.clientId,
        secret: creds.secret,
        access_token: accessToken,
      }),
    });

    if (resp.ok) return { removed: true, reason: null };

    const body = await resp.json().catch(() => ({}) as Record<string, unknown>);
    const code = typeof body.error_code === 'string' ? body.error_code : '';

    // Already gone at Plaid's end is the outcome we wanted anyway.
    if (code === 'ITEM_NOT_FOUND' || code === 'INVALID_ACCESS_TOKEN') {
      return { removed: true, reason: null };
    }

    return {
      removed: false,
      reason:
        typeof body.error_message === 'string'
          ? body.error_message
          : `Plaid returned ${resp.status} when removing the item.`,
    };
  } catch (err) {
    return {
      removed: false,
      reason: err instanceof Error ? err.message : 'Could not reach Plaid to remove the item.',
    };
  }
}

/** The products block every link token should carry, in one place. */
export function linkProductConfig(): {
  products: string[];
  additional_consented_products: string[];
} {
  return {
    products: [...LINK_PRODUCTS],
    additional_consented_products: [...ADDITIONAL_CONSENTED_PRODUCTS],
  };
}

/**
 * `redirect_uri` for the link token, when one is configured.
 *
 * Required by OAuth institutions, which is most large US banks now. The
 * PLAID_REDIRECT_URI secret existed but was never passed to
 * /link/token/create, so an OAuth bank had nowhere to hand the user back to.
 *
 * Returns an empty object when unset rather than a null field: Plaid rejects
 * `redirect_uri: null` outright, so an absent secret must mean the key is
 * absent from the request body entirely.
 *
 * The URI must ALSO be registered on the Plaid dashboard's allowed redirect
 * URI list. Passing one Plaid has not seen fails with INVALID_FIELD.
 */
export function linkRedirectConfig(redirectUri: string | undefined): { redirect_uri?: string } {
  const trimmed = redirectUri?.trim();
  return trimmed ? { redirect_uri: trimmed } : {};
}
