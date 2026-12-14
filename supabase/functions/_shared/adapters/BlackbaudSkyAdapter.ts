/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { oauthCallbackUri } from '../oauthRedirect.ts';
import { resolveOAuthStateSecret, signOAuthState, verifyOAuthState } from './oauthState.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import type { ConnectorSpec } from '../connectors/types.ts';
import {
  fetchAll,
  type Authorize,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const AUTHORIZE_URL = 'https://oauth2.sky.blackbaud.com/authorization';
const TOKEN_URL = 'https://oauth2.sky.blackbaud.com/token';
export const SKY_API_BASE = 'https://api.sky.blackbaud.com';

/** Real clock and timer. The runtime's tests inject stubs; production never should. */
const runtimeDeps: RuntimeDeps = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

/**
 * One endpoint walk as sync-run warnings, so an incomplete sync never reports
 * clean success.
 *
 * The Raiser's Edge sync passed `skyFetchAll` no `onPartial` at all, so the
 * 200-page ceiling and every mid-walk stop were invisible: the run recorded the
 * rows it happened to get and reported success. Truncation and retries are
 * surfaced here instead of swallowed there.
 */
export function skyWalkWarnings(label: string, walk: FetchAllResult): string[] {
  const warnings: string[] = [];
  if (walk.truncated) {
    warnings.push(
      `${label}: stopped at the page ceiling after ${walk.pages} pages with the vendor still ` +
        'offering more, so this sync is INCOMPLETE and should be resumed from the checkpoint',
    );
  }
  if (walk.retries.length > 0) {
    warnings.push(
      `${label}: ${walk.retries.length} retried request(s): ${walk.retries.join('; ')}`,
    );
  }
  return warnings;
}

/**
 * Everything the Blackbaud SKY APIs share: one OAuth app, one subscription key,
 * one paging convention.
 *
 * Blackbaud sells Raiser's Edge NXT and Financial Edge NXT as separate products
 * but exposes both behind ONE developer app and ONE `Bb-Api-Subscription-Key`.
 * The token that reads `/constituent/v1/constituents` reads
 * `/generalledger/v1/accounts` too, subject to what the tenant has licensed. So
 * this class holds the credential handling and each product adapter holds only
 * its own endpoints and mapping.
 *
 * It is deliberately NOT one connector row for both. `integration_connectors` is
 * unique on `(nonprofit_id, provider)`, and an org that licenses Raiser's Edge
 * but not Financial Edge must be able to connect one and show the other as
 * unavailable, with its own status, cursor, and certification. The cost is a
 * second authorize round-trip for orgs that run both.
 */
export abstract class BlackbaudSkyAdapter extends BaseAdapter {
  /** Which SKY product this adapter reads. Used only for error messages. */
  protected abstract productLabel: string;

  /**
   * One callback path per provider, because that is where the provider key
   * actually comes from.
   *
   * `ProviderOAuthCallback` is a generic React page mounted once per provider at
   * `/auth/<provider>/callback` and told which provider it is by its ROUTE prop.
   * The signed state carries `nonprofit_id`, `return_url`, `ts` and `nonce` and
   * nothing else, so it cannot disambiguate two SKY connectors. Giving each one
   * its own path is what keeps a Financial Edge authorization from being
   * persisted onto the Raiser's Edge connector row.
   *
   * Both paths must be registered on the one Blackbaud application.
   */
  protected redirectUri(): string {
    return oauthCallbackUri(this.provider);
  }

  protected subscriptionKey(): string {
    const key = Deno.env.get('BLACKBAUD_SUBSCRIPTION_KEY');
    if (!key) throw new Error('Blackbaud subscription key not configured');
    return key;
  }

  async connect(params: Record<string, any>): Promise<any> {
    const clientId = Deno.env.get('BLACKBAUD_CLIENT_ID');
    if (!clientId) throw new Error('Blackbaud Client ID not configured');

    const stateSecret = resolveOAuthStateSecret();
    if (!stateSecret) throw new Error('Blackbaud OAuth state secret not configured');
    const state = await signOAuthState(stateSecret, {
      nonprofitId: this.nonprofitId,
      returnUrl: params?.returnUrl || '/dashboard',
    });

    const url =
      `${AUTHORIZE_URL}?response_type=code&client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(this.redirectUri())}` +
      `&state=${encodeURIComponent(state)}`;
    return { url };
  }

  async completeProviderAuth(params: Record<string, any>): Promise<any> {
    const { code, state } = params;
    if (!code) throw new Error(`${this.productLabel} authorization code is required`);

    const verified = await verifyOAuthState(resolveOAuthStateSecret(), state);
    if (!verified.valid) throw new Error(`Invalid or expired ${this.productLabel} OAuth state`);
    if (verified.nonprofitId !== this.nonprofitId) {
      throw new Error(`${this.productLabel} OAuth state does not match the connecting workspace`);
    }

    const tokens = await this.exchangeToken({ grant_type: 'authorization_code', code });
    const connector = await this.persistTokens(tokens);
    return {
      success: true,
      connectorId: connector.id,
      return_url: verified.returnUrl || '/dashboard',
    };
  }

  async disconnect(): Promise<any> {
    await this.supabase
      .from('integration_connectors')
      .update({ status: 'disconnected', is_enabled: false, updated_at: this.now() })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider);
  }

  async getStatus(): Promise<any> {
    const { data: conn } = await this.supabase
      .from('integration_connectors')
      .select('*')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .single();
    return conn;
  }

  /**
   * Walk one endpoint of a SKY connector spec through the shared runtime.
   *
   * This is what replaced `skyFetchAll` for Raiser's Edge, and it is the whole
   * point of the C1 retrofit: paging, the 429 that honours the vendor's own
   * `Retry-After`, the backoff on a transient 5xx, and the single 401 re-auth
   * are all solved once in `connectors/runtime/` rather than privately here.
   * `skyFetchAll` mentioned none of them, so a rate limit ended a Raiser's Edge
   * sync either loudly (page one) or silently (any later page).
   *
   * The subscription key rides in `headers` because it is a property of OUR
   * application and never expires with the org's grant; only the bearer is
   * re-resolved on a 401, which is exactly the split `authorize` exists for.
   *
   * `since` is only ever sent when the ENDPOINT declares which field carries it
   * (`fetchAll` refuses to guess a name), which is why Raiser's Edge may keep
   * calling this with two arguments while the General Ledger endpoints, whose
   * `since` is `last_modified`, pass a window.
   */
  protected skyWalk(
    spec: Readonly<ConnectorSpec>,
    endpoint: string,
    options: { since?: string } = {},
  ): Promise<FetchAllResult> {
    return fetchAll({
      spec,
      endpoint,
      baseUrl: SKY_API_BASE,
      headers: { 'Bb-Api-Subscription-Key': this.subscriptionKey() },
      authorize: this.oauthHeaders(),
      deps: runtimeDeps,
      since: options.since,
    });
  }

  /**
   * The runtime's `authorize` callback for one walk.
   *
   * The first call takes the stored token while it is still good, which is
   * `withFreshAccessToken`'s whole job. A LATER call only ever happens because
   * SKY answered 401, and at that point the stored token is dead whatever its
   * recorded expiry says, so returning it again would guarantee the second 401
   * and turn the re-auth into ceremony. The second call therefore refreshes
   * unconditionally. Same shape as `HubSpotAdapter.oauthHeaders`, which is the
   * adapter this seam was proven on.
   */
  protected oauthHeaders(): Authorize {
    let calls = 0;
    return async () => {
      calls += 1;
      const token = calls === 1 ? await this.getValidAccessToken(null) : await this.forceRefresh();
      return { Authorization: `Bearer ${token}` };
    };
  }

  /**
   * Exchange the refresh token and persist, ignoring the stored expiry.
   *
   * Blackbaud ROTATES the refresh token on every exchange, so the persist here
   * is load-bearing rather than housekeeping: drop the rotated value and the org
   * is disconnected an hour later.
   */
  protected async forceRefresh(): Promise<string> {
    const tokens = await this.loadOAuthTokens();
    if (!tokens?.refreshToken) {
      throw new Error(
        `${this.productLabel} rejected the stored access token and no refresh token is stored. ` +
          'The workspace has to authorize the connection again.',
      );
    }
    const refreshed = await this.exchangeToken({
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
    });
    if (!refreshed?.access_token) {
      throw new Error(`${this.productLabel} refresh returned no access token`);
    }
    await this.persistTokens(refreshed);
    return refreshed.access_token;
  }

  /**
   * `skyFetchAll`, the private `limit`/`offset` loop, was deleted here by C1.9
   * on 2026-09-02, which is the condition the C1.4 cell wrote down when it left
   * the method standing: "when C1.9 lands, this method and `skyFetchAll`'s
   * callers go together."
   *
   * `FinancialEdgeAdapter` was its last three callers (`/accounts/codes`,
   * `/accounts`, `/transactiondistributions`) and they now go through `skyWalk`
   * above, driven by `specs/financialedge.ts`. Verified by grep before removal:
   * every remaining occurrence of the name in this repo is prose in a comment.
   *
   * What went with it: a 200-page ceiling announced through an `onPartial`
   * callback the caller had to opt into, and no mention of 429, `Retry-After` or
   * backoff anywhere in it. What replaced it: one paging idiom for every SKY
   * read, the vendor's own `Retry-After` honoured, and the ceiling reported as
   * `truncated` on the sync run.
   */

  /**
   * Read a SKY endpoint that is NOT a paged search.
   *
   * `/accounts/structure`, `/accounts/funds` and `/classes` take no `limit` or
   * `offset` at all, and one of them answers a bare array rather than the usual
   * `{ count, value }` envelope. Sending pagination at an endpoint that does not
   * declare it is how a connector earns an intermittent 400 that only shows up
   * on the tenant whose gateway happens to be strict.
   */
  protected async skyFetchOne(path: string, accessToken: string): Promise<any[]> {
    const resp = await fetchNoRedirect(`${SKY_API_BASE}${path}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Bb-Api-Subscription-Key': this.subscriptionKey(),
      },
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      throw new Error(`${this.productLabel} ${path} failed: ${resp.status} ${body.slice(0, 160)}`);
    }
    const data = await resp.json();
    return Array.isArray(data?.value) ? data.value : Array.isArray(data) ? data : [];
  }

  protected async exchangeToken(extra: Record<string, string>): Promise<any> {
    const clientId = Deno.env.get('BLACKBAUD_CLIENT_ID');
    const clientSecret = Deno.env.get('BLACKBAUD_CLIENT_SECRET');
    if (!clientId || !clientSecret) throw new Error('Blackbaud client credentials not configured');

    const resp = await fetchNoRedirect(TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      },
      body: new URLSearchParams({ redirect_uri: this.redirectUri(), ...extra }),
    });
    const tokens = await resp.json();
    if (!resp.ok) {
      throw new Error(tokens.error_description || `${this.productLabel} token exchange failed`);
    }
    return tokens;
  }

  protected async persistTokens(tokens: any) {
    return await this.saveOAuthTokens(tokens);
  }

  /**
   * Blackbaud rotates the refresh token on every exchange, so the persist step
   * inside withFreshAccessToken is load-bearing rather than housekeeping: drop
   * the rotated value and the org is disconnected an hour later.
   */
  protected async getValidAccessToken(_connector: any): Promise<string> {
    return await this.withFreshAccessToken(async (refreshToken) => {
      return await this.exchangeToken({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      });
    });
  }
}
