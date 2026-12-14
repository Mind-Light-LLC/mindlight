import { fetchNoRedirect } from '../../ssrfGuard.ts';

/**
 * Salesforce consent URL and the code exchange. `connect` without a code
 * returns the URL. Nothing here stores a token.
 */

const AUTHORIZE_URL = 'https://login.salesforce.com/services/oauth2/authorize';
const TOKEN_URL = 'https://login.salesforce.com/services/oauth2/token';

/** Read the org and keep a refresh token. No extra scopes. */
export const SALESFORCE_OAUTH_SCOPE = 'api refresh_token';

export function salesforceConsentUrl(clientId: string, redirectUri: string, state: string): string {
  return (
    `${AUTHORIZE_URL}?response_type=code` +
    `&client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${encodeURIComponent(SALESFORCE_OAUTH_SCOPE)}` +
    `&state=${encodeURIComponent(state)}`
  );
}

/** Exchange a consent code. The redirect URI must match the one on the consent URL. */
export async function exchangeSalesforceAuthorizationCode(
  code: string,
  redirectUri: string,
): Promise<Record<string, unknown>> {
  const clientId = Deno.env.get('SALESFORCE_CLIENT_ID') ?? '';
  const clientSecret = Deno.env.get('SALESFORCE_CLIENT_SECRET') ?? '';
  const tokenResp = await fetchNoRedirect(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code,
    }),
  });
  const parsed: unknown = await tokenResp.json();
  const tokens =
    parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  if (!tokenResp.ok) {
    const detail =
      typeof tokens.error_description === 'string'
        ? tokens.error_description
        : 'Salesforce token exchange failed';
    throw new Error(detail);
  }
  return tokens;
}
