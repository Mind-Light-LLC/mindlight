/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { oauthCallbackUri } from '../oauthRedirect.ts';
import { resolveOAuthStateSecret, signOAuthState, verifyOAuthState } from './oauthState.ts';
import type { CanonicalConstituent, CanonicalGift } from './mappers/canonical.ts';
import { mapHubspotContact, mapHubspotDeal } from './mappers/crmMappers.ts';
import { hubspotSpec } from '../connectors/specs/hubspot.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import {
  loadContactIdsBySourceId,
  planContactRowWrites,
  realEmail,
  writeContactRows,
} from '../importIdentity.ts';
import {
  fetchAll,
  type Authorize,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';

const AUTHORIZE_URL = 'https://app.hubspot.com/oauth/authorize';
const TOKEN_URL = 'https://api.hubapi.com/oauth/v1/token';
const API_BASE = 'https://api.hubapi.com/crm/v3/objects';
const SCOPES = 'crm.objects.contacts.read crm.objects.deals.read';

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

/** Projection context shared by the pure canonical -> row helpers. */
export interface HubSpotRowContext {
  nonprofitId: string;
  connectorId: string;
  runId: string;
  now: string;
}

/**
 * HubSpot deal stages are free-form ("closedwon", "appointmentscheduled", ...), but
 * donations.status is CHECK-constrained to pending/completed/refunded/failed. Only a
 * won deal is a real gift; a lost deal is failed; everything open is pending. The raw
 * stage is preserved in raw_data so nothing is lost.
 */
export function hubspotDealStatus(stage?: string): 'pending' | 'completed' | 'failed' {
  const s = (stage || '').toLowerCase();
  if (s.includes('closedwon') || s === 'won') return 'completed';
  if (s.includes('closedlost') || s === 'lost') return 'failed';
  return 'pending';
}

/** Pure: canonical constituent -> crm_contacts row. Exported for unit testing. */
export function hubspotContactRow(
  c: CanonicalConstituent,
  ctx: HubSpotRowContext,
): Record<string, unknown> {
  // No email is stored as null, never invented (T262); the next sync finds the
  // contact by its HubSpot id (`hubspotContactId`), not by email.
  const email = realEmail(c.email);
  return {
    nonprofit_id: ctx.nonprofitId,
    connector_id: ctx.connectorId,
    entity_type: c.entity_type,
    donor_type: c.entity_type === 'organization' ? 'organization' : 'individual',
    first_name: c.first_name ?? null,
    last_name: c.last_name ?? null,
    email,
    phone: c.phone ?? null,
    org_name: c.org_name ?? null,
    address_line1: c.address_line1 ?? null,
    address_city: c.address_city ?? null,
    address_state: c.address_state ?? null,
    address_zip: c.address_zip ?? null,
    tags: c.tags ?? [],
    // HubSpot deals are not linked to contacts here (needs the associations API),
    // so gift rollups stay 0 until that lands; the donor still shows up correctly.
    total_given: 0,
    gift_count: 0,
    source_updated_at: c.source_updated_at ?? null,
    mapping_version: 'canonical-v1',
    last_sync_run_id: ctx.runId,
    // The provider payload verbatim, alongside the ids, matching `constituentRow`
    // in mappers/rows.ts. `mapHubspotContact` captures every property HubSpot
    // sent; writing only the id here threw that away again one line later, so
    // HubSpot stayed lossy end to end while its mapper was already correct.
    raw_data: {
      source: 'hubspot',
      hubspot_contact_id: c.external_id,
      source_record: c.source_record ?? null,
    },
    updated_at: ctx.now,
  };
}

/** The HubSpot id a contact row was written from, the key its next sync finds it by. */
export function hubspotContactId(row: Record<string, unknown>): string | null {
  const id = (row.raw_data as Record<string, unknown> | null)?.hubspot_contact_id;
  return id === null || id === undefined || id === '' ? null : String(id);
}

/** Pure: canonical gift -> donations row. Exported for unit testing. */
export function hubspotDonationRow(
  g: CanonicalGift,
  ctx: HubSpotRowContext,
): Record<string, unknown> {
  return {
    nonprofit_id: ctx.nonprofitId,
    connector_id: ctx.connectorId,
    external_id: g.external_id,
    amount: g.amount,
    status: hubspotDealStatus(g.status),
    campaign: g.campaign ?? null,
    fund: g.fund ?? null,
    received_date: g.received_date ?? null,
    source: 'hubspot',
    integration_source: 'hubspot',
    source_updated_at: g.source_updated_at ?? null,
    mapping_version: 'canonical-v1',
    last_sync_run_id: ctx.runId,
    raw_data: {
      source: 'hubspot',
      deal_stage: g.status ?? null,
      // Same reason as the contact row: whatever this mapper could not place is
      // still here, so a better mapping can re-derive it without a resync.
      source_record: g.source_record ?? null,
    },
  };
}

/**
 * HubSpotAdapter: CRM connector for HubSpot (contacts + deals) over OAuth2.
 *
 * The nonprofit brings their own HubSpot account: they authorize our free OAuth
 * client app and we store their per-org access/refresh tokens encrypted in
 * connector_credentials, which no browser role can read. Their donor data flows only through Mind
 * Light infra. Provider payloads are normalized by the unit-tested mappers
 * (mapHubspotContact / mapHubspotDeal) into canonical shapes, then projected to
 * crm_contacts / donations rows by the pure helpers above.
 *
 * Fetching goes through the shared connector runtime driven by
 * `specs/hubspot.ts`: a full `paging.next.after` cursor walk per object,
 * honouring Retry-After on 429, backing off on transient failures, and
 * re-authorizing once on a 401. That last part is why HubSpot is the provider
 * this seam was proven on: its access tokens live 30 minutes, so a large org's
 * first full sync is exactly the walk most likely to outlive its token. The
 * private loop this replaced capped itself at 100 pages and stopped silently,
 * and treated a mid-walk failure as the end of the list once any record had
 * arrived, so a rate limit halfway through read as a complete sync.
 */
export class HubSpotAdapter extends BaseAdapter {
  protected override provider = 'hubspot' as const;
  protected override category = 'crm' as const;

  private redirectUri(): string {
    return oauthCallbackUri('hubspot');
  }

  /** Generate the OAuth2 authorization URL (signed state binds the target org). */
  async connect(params: Record<string, any>): Promise<any> {
    const clientId = Deno.env.get('HUBSPOT_CLIENT_ID');
    if (!clientId) throw new Error('HubSpot Client ID not configured');

    const stateSecret = resolveOAuthStateSecret();
    if (!stateSecret) throw new Error('HubSpot OAuth state secret not configured');
    const state = await signOAuthState(stateSecret, {
      nonprofitId: this.nonprofitId,
      returnUrl: params?.returnUrl || '/dashboard',
    });

    const url =
      `${AUTHORIZE_URL}?client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(this.redirectUri())}` +
      `&scope=${encodeURIComponent(SCOPES)}` +
      `&state=${encodeURIComponent(state)}`;
    return { url };
  }

  /** Exchange the OAuth code for tokens after verifying the signed state. */
  async completeProviderAuth(params: Record<string, any>): Promise<any> {
    const { code, state } = params;
    if (!code) throw new Error('HubSpot authorization code is required');

    const verified = await verifyOAuthState(resolveOAuthStateSecret(), state);
    if (!verified.valid) throw new Error('Invalid or expired HubSpot OAuth state');
    if (verified.nonprofitId !== this.nonprofitId) {
      throw new Error('HubSpot OAuth state does not match the connecting workspace');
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

  // HubSpot v3 has no cheap change-feed for contacts+deals together; re-run full.
  async incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    return this.fullSync(params);
  }

  async fullSync(_params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    if (!connector || connector.status !== 'connected') {
      throw new Error('Active HubSpot connector not found');
    }

    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });

    try {
      // One authorize closure per endpoint: each walk owns its own single
      // re-auth rather than sharing one budget across both.
      const [contacts, deals] = await Promise.all([
        fetchAll({
          spec: hubspotSpec,
          endpoint: 'contacts',
          baseUrl: API_BASE,
          headers: {},
          authorize: this.oauthHeaders(),
          deps: runtimeDeps,
        }),
        fetchAll({
          spec: hubspotSpec,
          endpoint: 'deals',
          baseUrl: API_BASE,
          headers: {},
          authorize: this.oauthHeaders(),
          deps: runtimeDeps,
        }),
      ]);
      const rawContacts = contacts.records as Record<string, unknown>[];
      const rawDeals = deals.records as Record<string, unknown>[];

      const ctx: HubSpotRowContext = {
        nonprofitId: this.nonprofitId,
        connectorId: connector.id,
        runId: run.id,
        now: this.now(),
      };

      const contactRows = rawContacts.map((r) => hubspotContactRow(mapHubspotContact(r), ctx));
      const dealRows = rawDeals.map((r) => hubspotDonationRow(mapHubspotDeal(r), ctx));

      if (contactRows.length > 0) {
        try {
          const existing = await loadContactIdsBySourceId(
            this.supabase,
            this.nonprofitId,
            'raw_data->>hubspot_contact_id',
          );
          const plan = planContactRowWrites(contactRows, hubspotContactId, existing);
          await writeContactRows(this.supabase, plan, 'HubSpot');
        } catch (error) {
          console.error('[HubSpotAdapter] contact write error:', (error as Error).message);
        }
      }
      if (dealRows.length > 0) {
        const { error } = await this.supabase
          .from('donations')
          .upsert(dealRows, { onConflict: 'nonprofit_id, connector_id, external_id' });
        if (error) console.error('[HubSpotAdapter] donation upsert error:', error.message);
      }

      const warnings = [...walkWarnings('contacts', contacts), ...walkWarnings('deals', deals)];

      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { contacts: contactRows.length, donations: dealRows.length },
        ...(warnings.length > 0 ? { warnings } : {}),
      };
      await this.completeSyncRun(run.id, result);
      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }

  private async exchangeToken(extra: Record<string, string>): Promise<any> {
    const clientId = Deno.env.get('HUBSPOT_CLIENT_ID');
    const clientSecret = Deno.env.get('HUBSPOT_CLIENT_SECRET');
    if (!clientId || !clientSecret) throw new Error('HubSpot client credentials not configured');

    const resp = await fetchNoRedirect(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: this.redirectUri(),
        ...extra,
      }),
    });
    const tokens = await resp.json();
    if (!resp.ok) throw new Error(tokens.message || 'HubSpot token exchange failed');
    return tokens;
  }

  private async persistTokens(tokens: any) {
    // HubSpot access tokens are short lived (1800s), so the refresh path below
    // is the normal case rather than the exception.
    return await this.saveOAuthTokens({ ...tokens, expires_in: tokens.expires_in ?? 1800 });
  }

  /** Return a live access token, refreshing (and re-persisting) if near expiry. */
  private async getValidAccessToken(): Promise<string> {
    return await this.withFreshAccessToken(async (refreshToken) => {
      const tokens = await this.exchangeToken({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      });
      return { ...tokens, expires_in: tokens.expires_in ?? 1800 };
    });
  }

  /**
   * The runtime's `authorize` callback for one walk.
   *
   * The first call takes the stored token while it is still good, which is
   * `withFreshAccessToken`'s whole job. A LATER call only ever happens because
   * HubSpot answered 401, and at that point the stored token is dead whatever
   * its recorded expiry says, so returning it again would guarantee the second
   * 401 and turn the re-auth into ceremony. The second call therefore refreshes
   * unconditionally.
   */
  private oauthHeaders(): Authorize {
    let calls = 0;
    return async () => {
      calls += 1;
      const token = calls === 1 ? await this.getValidAccessToken() : await this.forceRefresh();
      return { Authorization: `Bearer ${token}` };
    };
  }

  /** Exchange the refresh token and persist, ignoring the stored expiry. */
  private async forceRefresh(): Promise<string> {
    const tokens = await this.loadOAuthTokens();
    if (!tokens?.refreshToken) {
      throw new Error(
        'HubSpot rejected the stored access token and no refresh token is stored. ' +
          'The workspace has to authorize HubSpot again.',
      );
    }
    const refreshed = await this.exchangeToken({
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
    });
    if (!refreshed?.access_token) throw new Error('HubSpot refresh returned no access token');
    await this.persistTokens(refreshed);
    return refreshed.access_token;
  }
}
