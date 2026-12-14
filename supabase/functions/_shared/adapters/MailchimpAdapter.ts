/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { oauthCallbackUri } from '../oauthRedirect.ts';
import { resolveOAuthStateSecret, signOAuthState, verifyOAuthState } from './oauthState.ts';
import { mapMailchimpMember } from './mappers/crmMappers.ts';
import { constituentRow, type RowContext } from './mappers/rows.ts';
import { mailchimpSpec } from '../connectors/specs/mailchimp.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import {
  fetchAll,
  type Authorize,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const AUTHORIZE_URL = 'https://login.mailchimp.com/oauth2/authorize';
const TOKEN_URL = 'https://login.mailchimp.com/oauth2/token';
const METADATA_URL = 'https://login.mailchimp.com/oauth2/metadata';

/** Real clock and timer. The runtime's tests inject stubs; production never should. */
const runtimeDeps: RuntimeDeps = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

/**
 * One endpoint walk as sync-run warnings, so an incomplete sync never reports
 * clean success. Truncation and retries are surfaced, not swallowed.
 */
function walkWarnings(label: string, walk: FetchAllResult): string[] {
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
 * MailchimpAdapter: marketing-audience connector over OAuth2.
 *
 * The org authorizes our free OAuth client app; we store their per-org access
 * token encrypted. Mailchimp is region-sharded, so after the token exchange we
 * read the OAuth `metadata` endpoint to learn the account's data center (`dc`)
 * and pin the API base to it. Marketing has no gifts, so this syncs members
 * (constituents) only, normalized by the unit-tested mapMailchimpMember.
 *
 * Fetching goes through the shared connector runtime driven by
 * `specs/mailchimp.ts`: a `count`/`offset` walk of the audiences and then of
 * each audience's members, honouring `Retry-After` on a 429, backing off on
 * transient failures, and re-authorizing once on a 401. The private loop this
 * replaced capped itself at 100 pages and stopped silently, never paged the
 * audience list at all, and carried no backoff of any kind, so one rate limit
 * on the first page failed every audience at once.
 *
 * The base URL is assembled here rather than in the spec, twice over: the host
 * carries the account's `dc` from the encrypted credential bag, and the members
 * path carries an audience id that is not known until the audiences walk has
 * run. Both are supplied per call, exactly as Salesforce supplies its per-org
 * instance URL.
 */
export class MailchimpAdapter extends BaseAdapter {
  protected override provider = 'mailchimp' as const;
  protected override category = 'marketing' as const;

  private redirectUri(): string {
    return oauthCallbackUri('mailchimp');
  }

  async connect(params: Record<string, any>): Promise<any> {
    const clientId = Deno.env.get('MAILCHIMP_CLIENT_ID');
    if (!clientId) throw new Error('Mailchimp Client ID not configured');

    const stateSecret = resolveOAuthStateSecret();
    if (!stateSecret) throw new Error('Mailchimp OAuth state secret not configured');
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
    if (!code) throw new Error('Mailchimp authorization code is required');

    const verified = await verifyOAuthState(resolveOAuthStateSecret(), state);
    if (!verified.valid) throw new Error('Invalid or expired Mailchimp OAuth state');
    if (verified.nonprofitId !== this.nonprofitId) {
      throw new Error('Mailchimp OAuth state does not match the connecting workspace');
    }

    const clientId = Deno.env.get('MAILCHIMP_CLIENT_ID');
    const clientSecret = Deno.env.get('MAILCHIMP_CLIENT_SECRET');
    if (!clientId || !clientSecret) throw new Error('Mailchimp client credentials not configured');

    const tokenResp = await fetchNoRedirect(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: this.redirectUri(),
        code,
      }),
    });
    const tokens = await tokenResp.json();
    if (!tokenResp.ok)
      throw new Error(tokens.error_description || 'Mailchimp token exchange failed');

    // Mailchimp is region-sharded: learn the data center for this account so we
    // hit the right API host. Tokens do not expire, so there is no refresh flow.
    const metaResp = await fetchNoRedirect(METADATA_URL, {
      headers: { Authorization: `OAuth ${tokens.access_token}` },
    });
    const meta = await metaResp.json();
    if (!metaResp.ok || !meta.dc) throw new Error('Mailchimp metadata lookup failed');

    // Mailchimp tokens do not expire, so no refresh token and no expiry. The
    // data center prefix travels with the credential because every API call
    // needs it to build the host.
    const connector = await this.saveOAuthTokens(
      { access_token: tokens.access_token },
      { dc: meta.dc },
    );
    await this.supabase
      .from('integration_connectors')
      .update({
        account_metadata: { dc: meta.dc, api_endpoint: meta.api_endpoint, login: meta.login },
      })
      .eq('id', connector.id);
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

  async incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    return this.fullSync(params);
  }

  async fullSync(_params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    if (!connector || connector.status !== 'connected') {
      throw new Error('Active Mailchimp connector not found');
    }

    const credentials = await this.loadOAuthTokens();
    const dc = credentials?.extra?.dc as string | undefined;
    if (!dc) throw new Error('Mailchimp data center missing; reconnect required');
    // Checked before the run row is written so a disconnected org fails fast and
    // legibly. The token itself is resolved per walk by `oauthHeaders`, which is
    // also what re-reads it after a 401.
    if (!credentials?.accessToken) {
      throw new Error('Mailchimp access token missing; reconnect required');
    }
    // The host carries the account's data center, read back out of the
    // encrypted credential bag. A stored value in the leading label of a
    // hostname is host injection if anything can write that row, which is why
    // every request goes through the runtime's guarded fetch
    // (`fetchGuardedRedirects`, re-validating every redirect hop) rather than a
    // bare one. That check is now the runtime's default rather than this
    // adapter's private helper.
    const apiBase = `https://${dc}.api.mailchimp.com/3.0`;
    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });

    try {
      const audiences = await fetchAll({
        spec: mailchimpSpec,
        endpoint: 'lists',
        baseUrl: apiBase,
        headers: {},
        authorize: this.oauthHeaders(),
        deps: runtimeDeps,
      });
      const listIds = (audiences.records as { id?: unknown }[])
        .map((l) => (typeof l?.id === 'string' ? l.id : null))
        .filter((id): id is string => id !== null);

      const ctx: RowContext = {
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: run.id,
        now: this.now(),
      };

      const warnings = walkWarnings('audiences', audiences);
      let synced = 0;
      for (const listId of listIds) {
        // One authorize closure per walk: each audience owns its own single
        // re-auth rather than sharing one budget across the whole sync.
        const members = await fetchAll({
          spec: mailchimpSpec,
          endpoint: 'members',
          baseUrl: `${apiBase}/lists/${listId}`,
          headers: {},
          authorize: this.oauthHeaders(),
          deps: runtimeDeps,
        });
        warnings.push(...walkWarnings(`audience ${listId} members`, members));

        const rows = members.records.map((m) =>
          constituentRow(mapMailchimpMember(m), ctx, 'mailchimp'),
        );
        if (rows.length > 0) {
          const { error } = await this.supabase
            .from('crm_contacts')
            .upsert(rows, { onConflict: 'nonprofit_id, email' });
          if (error) console.error('[MailchimpAdapter] contact upsert error:', error.message);
          else synced += rows.length;
        }
      }

      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { contacts: synced },
        ...(warnings.length > 0 ? { warnings } : {}),
      };
      await this.completeSyncRun(run.id, result);
      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }

  /**
   * The runtime's `authorize` callback for one walk.
   *
   * HubSpot's equivalent forces a refresh on the second call, because its
   * stored token can be alive by the clock and dead to the vendor. Mailchimp
   * has no refresh grant at all: its access tokens do not expire, which is why
   * `completeProviderAuth` stores no refresh token and why this must NOT reach
   * for `withFreshAccessToken` (that helper throws on a stored expiry it cannot
   * refresh, and the expiry recorded for a Mailchimp token is a default rather
   * than a fact the vendor stated).
   *
   * So what a second call buys is narrow and worth stating plainly. It re-reads
   * the credential row, which is the only way a token replaced mid-sync by a
   * concurrent reconnect is picked up. When the row is unchanged the vendor
   * answers 401 again and the runtime stops with the right sentence: with no
   * expiry to blame, a Mailchimp 401 means the grant was revoked in Mailchimp's
   * own UI, and re-authorizing the workspace is the only remedy. The old code
   * turned that into `Mailchimp request failed: 401` with the body attached.
   */
  private oauthHeaders(): Authorize {
    return async () => {
      const tokens = await this.loadOAuthTokens();
      if (!tokens?.accessToken) {
        throw new Error('Mailchimp access token missing; reconnect required');
      }
      return { Authorization: `Bearer ${tokens.accessToken}` };
    };
  }
}
