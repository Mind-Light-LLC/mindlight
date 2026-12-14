/**
 * Intuit OAuth: the consent URL `connect` sends the browser to, and the two
 * token exchanges. Moved out of `QuickBooksAdapter`, which keeps the signed
 * state and stores what the exchanges return; nothing here needs adapter state.
 */
import { oauthCallbackUri } from '../../oauthRedirect.ts';
import { fetchNoRedirect } from '../../ssrfGuard.ts';

/** Intuit's one token endpoint: the code exchange and every refresh post here. */
const TOKEN_URL = 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer';

/** Intuit's revoke endpoint. A 200 body is empty. A 400 means the token is already dead. */
export const QUICKBOOKS_REVOKE_URL = 'https://developer.api.intuit.com/v2/oauth2/tokens/revoke';

/**
 * Accounting is read and write. `postQuickBooksBill` creates bills, so a
 * read-only scope would break governed writes. Intuit does not offer a
 * separate read-only accounting scope that can post a bill.
 */
export const QUICKBOOKS_OAUTH_SCOPE = 'com.intuit.quickbooks.accounting';

/** Intuit's token response, as the adapter reads it. */
export interface QuickBooksTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  /** Set when Intuit refuses a code exchange, which then throws with it. */
  error_description?: string;
}

/** Where Intuit returns the browser after consent. The code exchange must name the same URI. */
export function quickBooksRedirectUri(): string {
  return oauthCallbackUri('quickbooks');
}

/** The consent screen for the accounting scope, carrying the signed state. */
export function quickBooksConsentUrl(clientId: string, redirectUri: string, state: string): string {
  return `https://appcenter.intuit.com/connect/oauth2?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${QUICKBOOKS_OAUTH_SCOPE}&state=${encodeURIComponent(state)}`;
}

/** Exchange the consent code for the connection's first tokens. */
export async function exchangeQuickBooksCode(code: string): Promise<QuickBooksTokens> {
  const clientId = Deno.env.get('QUICKBOOKS_CLIENT_ID');
  const clientSecret = Deno.env.get('QUICKBOOKS_CLIENT_SECRET');
  const redirectUri = quickBooksRedirectUri();

  const tokenResp = await fetchNoRedirect(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }),
  });

  const tokens: QuickBooksTokens = await tokenResp.json();
  if (!tokenResp.ok)
    throw new Error(tokens.error_description || 'QuickBooks token exchange failed');
  return tokens;
}

/**
 * Exchange a stored refresh token for new tokens. Intuit ROTATES the refresh
 * token on every exchange, so the caller must store what comes back.
 */
export async function exchangeQuickBooksRefreshToken(
  refreshToken: string,
): Promise<QuickBooksTokens> {
  const clientId = Deno.env.get('QUICKBOOKS_CLIENT_ID');
  const clientSecret = Deno.env.get('QUICKBOOKS_CLIENT_SECRET');

  const refreshResp = await fetchNoRedirect(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  const tokens: QuickBooksTokens = await refreshResp.json();
  if (!refreshResp.ok) throw new Error('QuickBooks token refresh failed. Please reconnect.');
  return tokens;
}

/** The revoke call. The refresh token is the one that must be revoked. */
export function quickBooksRevokeRequest(
  clientId: string,
  clientSecret: string,
  token: string,
): { url: string; init: RequestInit } {
  return {
    url: QUICKBOOKS_REVOKE_URL,
    init: {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      },
      body: JSON.stringify({ token }),
    },
  };
}

/**
 * True when Intuit accepted the revoke or the token was already invalid.
 * Other statuses keep the local ciphertext so a retry can still revoke it.
 */
export function quickBooksRevokeSettled(status: number): boolean {
  return status === 200 || status === 400;
}

/** Revoke one token. Missing app credentials or a missing token does not count as revoked. */
export async function revokeQuickBooksToken(
  token: string,
): Promise<{ revoked: boolean; status: number }> {
  const clientId = Deno.env.get('QUICKBOOKS_CLIENT_ID') ?? '';
  const clientSecret = Deno.env.get('QUICKBOOKS_CLIENT_SECRET') ?? '';
  if (!clientId || !clientSecret || !token) return { revoked: false, status: 0 };
  const request = quickBooksRevokeRequest(clientId, clientSecret, token);
  const response = await fetchNoRedirect(request.url, request.init);
  return { revoked: quickBooksRevokeSettled(response.status), status: response.status };
}
