/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BaseAdapter } from './BaseAdapter.ts';
import type { ConnectorSyncResult } from '../connectorContract.ts';
import { computeReconciliation } from '../connectorGovernance.ts';
import type { ConnectorWriteExternalRef, ConnectorWritePlan } from '../connectorWriteContract.ts';
import { readExternalRef } from './mappers/writeMappers.ts';
import { salesforceSpec } from '../connectors/specs/salesforce.ts';
import { oauthCallbackUri } from '../oauthRedirect.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import { resolveOAuthStateSecret, signOAuthState } from './oauthState.ts';
import { exchangeSalesforceAuthorizationCode, salesforceConsentUrl } from './salesforce/oauth.ts';
import {
  fetchAll,
  type FetchAllResult,
  type RuntimeDeps,
} from '../connectors/runtime/restApiKey.ts';
import { TRANSFORMS } from '../connectors/transforms.ts';
import type { QuarantinedRecord } from '../connectorImport/types.ts';

/** The code exchange and every refresh post here. */
const TOKEN_URL = 'https://login.salesforce.com/services/oauth2/token';

/** Real clock and timer. The runtime's tests inject stubs; production never should. */
const runtimeDeps: RuntimeDeps = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

function asObj(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function str(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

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
 * SalesforceAdapter: Implementation of the Salesforce CRM connector.
 * Handles OAuth2 authentication, token refreshing, SOQL-based cursor walks,
 * `source_totals` capture, and row-level quarantine accounting.
 * No `any`. No em dashes.
 */
export class SalesforceAdapter extends BaseAdapter {
  protected override provider = 'salesforce' as const;
  protected override category = 'crm' as const;

  constructor(provider: string, nonprofitId: string, supabase: unknown) {
    super(provider, nonprofitId, supabase);
  }

  /**
   * Starts consent when no code is present. A code completes the exchange.
   * The first call must return a URL, or the Connect tile cannot open Salesforce.
   */
  async connect(params: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (str(params.code)) return await this.finishConsent(params);
    const clientId = Deno.env.get('SALESFORCE_CLIENT_ID') ?? '';
    if (!clientId) throw new Error('Salesforce Client ID not configured');
    const stateSecret = resolveOAuthStateSecret();
    if (!stateSecret) throw new Error('Salesforce OAuth state secret not configured');
    const state = await signOAuthState(stateSecret, {
      nonprofitId: this.nonprofitId,
      returnUrl: str(params.returnUrl) || '/dashboard',
    });
    const redirectUri = oauthCallbackUri('salesforce');
    return { url: salesforceConsentUrl(clientId, redirectUri, state) };
  }

  private async finishConsent(params: Record<string, unknown>): Promise<Record<string, unknown>> {
    const code = str(params.code);
    if (!code) throw new Error('Salesforce authorization code is required');
    const tokens = await exchangeSalesforceAuthorizationCode(code, oauthCallbackUri('salesforce'));

    const connector = await this.saveOAuthTokens({
      access_token: str(tokens.access_token),
      refresh_token: str(tokens.refresh_token),
      expires_in: typeof tokens.expires_in === 'number' ? tokens.expires_in : undefined,
    });
    const identityUrl = str(tokens.id) ?? '';
    await this.supabase
      .from('integration_connectors')
      .update({
        account_metadata: {
          instance_url: str(tokens.instance_url) ?? null,
          org_id: identityUrl ? (identityUrl.split('/').pop() ?? null) : null,
        },
      })
      .eq('id', connector.id);

    return {
      connectorId: connector.id,
      status: 'connected',
    };
  }

  /**
   * Alias for connect to match unified router expectations.
   */
  async completeProviderAuth(params: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!str(params.code)) throw new Error('Salesforce authorization code is required');
    return await this.finishConsent(params);
  }

  async disconnect(): Promise<void> {
    await this.supabase
      .from('integration_connectors')
      .update({ status: 'disconnected', is_enabled: false, updated_at: this.now() })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider);
  }

  async getStatus(): Promise<Record<string, unknown> | null> {
    const { data: conn } = await this.supabase
      .from('integration_connectors')
      .select('*')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .single();
    return conn ? asObj(conn) : null;
  }

  async incrementalSync(params: Record<string, unknown>): Promise<ConnectorSyncResult> {
    return await this.fullSync(params);
  }

  /**
   * Write-out: create the Opportunity or Contact/Account described by an already
   * governed plan.
   */
  async writeRecord(
    plan: ConnectorWritePlan,
    connector: Record<string, unknown>,
  ): Promise<ConnectorWriteExternalRef> {
    const instanceUrl = str(asObj(connector?.account_metadata).instance_url);
    if (!instanceUrl) {
      throw new Error('Salesforce instance URL is missing on the connector. Reconnect Salesforce.');
    }
    const envelope = plan.envelope;
    if (!envelope) throw new Error('Salesforce write plan carried no request envelope');

    const accessToken = await this.getValidAccessToken(connector);
    const writeUrl = `${instanceUrl.replace(/\/$/, '')}${envelope.path}`;
    const resp = await fetchNoRedirect(writeUrl, {
      method: envelope.method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(envelope.body),
    });

    const data: unknown = await resp.json().catch(() => null);
    const dataObj = asObj(data);
    if (!resp.ok || dataObj.success === false) {
      const firstArrMsg = Array.isArray(data) ? str(asObj(data[0]).message) : undefined;
      const firstErrMsg = Array.isArray(dataObj.errors) ? str(dataObj.errors[0]) : undefined;
      const detail = firstArrMsg || firstErrMsg || `HTTP ${resp.status} ${resp.statusText}`;
      throw new Error(`Salesforce rejected the write: ${detail}`);
    }

    return readExternalRef('salesforce', dataObj, { instanceUrl });
  }

  /**
   * Performs a full sync of Contacts, Opportunities, and Campaigns.
   */
  async fullSync(_params: Record<string, unknown>): Promise<ConnectorSyncResult> {
    const connector = await this.requireSyncableConnector();
    const statusRow = await this.getStatus();
    const instanceUrl = str(asObj(statusRow?.account_metadata).instance_url);
    if (!instanceUrl) {
      throw new Error('Salesforce instance URL is missing on the connector. Reconnect Salesforce.');
    }

    const accessToken = await this.getValidAccessToken(statusRow);
    const run = await this.startSyncRun('full', { mapping_version: 'canonical-v1' });

    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [contacts, opportunities, campaigns] = await Promise.all([
        fetchAll({
          spec: salesforceSpec,
          endpoint: 'contacts',
          baseUrl: instanceUrl,
          headers,
          deps: runtimeDeps,
        }),
        fetchAll({
          spec: salesforceSpec,
          endpoint: 'opportunities',
          baseUrl: instanceUrl,
          headers,
          deps: runtimeDeps,
        }),
        fetchAll({
          spec: salesforceSpec,
          endpoint: 'campaigns',
          baseUrl: instanceUrl,
          headers,
          deps: runtimeDeps,
        }),
      ]);

      const sourceTotals = {
        contacts: contacts.records.length,
        donations: opportunities.records.length,
        campaigns: campaigns.records.length,
      };

      const processed = await this.processSyncData(
        String(run.id),
        connector.id,
        contacts.records,
        opportunities.records,
        campaigns.records,
      );

      const warnings: string[] = [
        ...walkWarnings('contacts', contacts),
        ...walkWarnings('opportunities', opportunities),
        ...walkWarnings('campaigns', campaigns),
      ];
      if (processed.quarantined.length > 0) {
        warnings.push(
          `Quarantined ${processed.quarantined.length} Salesforce record(s) lacking required fields or valid dates/amounts.`,
        );
      }

      const canonicalTotals = {
        contacts: processed.contactsSynced + processed.quarantinedContacts,
        donations: processed.donationsSynced + processed.quarantinedOpportunities,
        campaigns: processed.campaignsSynced + processed.quarantinedCampaigns,
      };
      const reconciliation = computeReconciliation({
        sourceTotals,
        canonicalTotals,
        countTolerance: 0,
      });

      const completeForLedger: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: String(run.id),
        synced: {
          contacts: processed.contactsSynced,
          donations: processed.donationsSynced,
          campaigns: processed.campaignsSynced,
        },
        sourceTotals,
        canonicalTotals,
        reconciliation,
        ...(warnings.length > 0 ? { warnings } : {}),
      };

      await this.completeSyncRun(String(run.id), {
        provider: this.provider,
        connectorId: connector.id,
        runId: String(run.id),
        synced: completeForLedger.synced,
        ...(warnings.length > 0 ? { warnings } : {}),
      });
      const finalStatus = reconciliation.status === 'passed' ? 'success' : 'degraded';
      await this.supabase
        .from('integration_sync_runs')
        .update({
          status: finalStatus,
          source_totals: sourceTotals,
          canonical_totals: canonicalTotals,
          reconciliation,
          ...(processed.quarantined.length > 0 ? { errors: processed.quarantined } : {}),
        })
        .eq('id', run.id);

      return {
        ...completeForLedger,
        ...(processed.quarantined.length > 0 ? { errors: processed.quarantined } : {}),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.failSyncRun(String(run.id), msg);
      throw err;
    }
  }

  private async getValidAccessToken(_connector: unknown): Promise<string> {
    return await this.withFreshAccessToken(async (refreshToken) => {
      const clientId = Deno.env.get('SALESFORCE_CLIENT_ID') ?? '';
      const clientSecret = Deno.env.get('SALESFORCE_CLIENT_SECRET') ?? '';

      const refreshResp = await fetchNoRedirect(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
        }),
      });

      const data = asObj(await refreshResp.json());
      if (!refreshResp.ok) {
        throw new Error(str(data.error_description) ?? 'Salesforce refresh failed');
      }
      return {
        access_token: str(data.access_token),
        refresh_token: str(data.refresh_token),
        expires_in: 3600,
      };
    });
  }

  private async processSyncData(
    runId: string,
    connectorId: string,
    contacts: unknown[],
    opportunities: unknown[],
    campaigns: unknown[],
  ): Promise<{
    contactsSynced: number;
    donationsSynced: number;
    campaignsSynced: number;
    quarantinedContacts: number;
    quarantinedOpportunities: number;
    quarantinedCampaigns: number;
    quarantined: QuarantinedRecord[];
  }> {
    const { supabase, nonprofitId } = this;
    const quarantined: QuarantinedRecord[] = [];
    let quarantinedContacts = 0;
    let quarantinedOpportunities = 0;
    let quarantinedCampaigns = 0;

    const contactRows: Array<Record<string, unknown>> = [];
    for (const raw of contacts) {
      const c = asObj(raw);
      const extId = str(c.Id);
      const email = str(c.Email);
      if (!email) {
        quarantinedContacts += 1;
        quarantined.push({
          external_id: extId ?? 'missing_id',
          phase: 'contacts',
          message:
            'Contact missing Email required for inline upsert; use chunked sync for email-less contacts',
        });
        continue;
      }
      contactRows.push({
        nonprofit_id: nonprofitId,
        connector_id: connectorId,
        entity_type: 'person',
        first_name: str(c.FirstName) ?? 'Unknown',
        last_name: str(c.LastName) ?? 'Contact',
        email,
        phone: str(c.Phone) ?? null,
        address_line1: str(c.MailingStreet) ?? null,
        address_city: str(c.MailingCity) ?? null,
        address_state: str(c.MailingState) ?? null,
        address_zip: str(c.MailingPostalCode) ?? null,
        source_updated_at: str(c.LastModifiedDate) ?? null,
        last_sync_run_id: runId,
      });
    }
    if (contactRows.length > 0) {
      await supabase
        .from('crm_contacts')
        .upsert(contactRows, { onConflict: 'nonprofit_id, email' });
    }

    const donationRows: Array<Record<string, unknown>> = [];
    for (const raw of opportunities) {
      const o = asObj(raw);
      const extId = str(o.Id);
      const closeDate = str(o.CloseDate);
      const parsedAmount =
        o.Amount === null || o.Amount === undefined
          ? 0
          : (TRANSFORMS.parseAmount(o.Amount, {}) as number | null);
      if (!extId || !closeDate || parsedAmount === null || parsedAmount < 0) {
        quarantinedOpportunities += 1;
        quarantined.push({
          external_id: extId ?? 'missing_id',
          phase: 'opportunities',
          message: !extId
            ? 'Opportunity missing Id'
            : !closeDate
              ? 'Opportunity missing CloseDate'
              : `Opportunity has invalid Amount '${String(o.Amount ?? '')}'`,
        });
        continue;
      }
      donationRows.push({
        nonprofit_id: nonprofitId,
        connector_id: connectorId,
        external_id: extId,
        amount: parsedAmount,
        donor_name: str(asObj(o.Account).Name) ?? 'SF Account',
        status: str(o.StageName) === 'Closed Won' ? 'completed' : 'pending',
        source: 'salesforce',
        campaign: str(asObj(o.Campaign).Name) ?? null,
        created_at: closeDate,
        last_sync_run_id: runId,
      });
    }
    if (donationRows.length > 0) {
      await supabase
        .from('donations')
        .upsert(donationRows, { onConflict: 'nonprofit_id, connector_id, external_id' });
    }

    let campaignsSynced = 0;
    for (const raw of campaigns) {
      const camp = asObj(raw);
      if (!str(camp.Id) || !str(camp.Name)) {
        quarantinedCampaigns += 1;
        quarantined.push({
          external_id: str(camp.Id) ?? 'missing_id',
          phase: 'campaigns',
          message: 'Campaign missing Id or Name',
        });
      } else {
        campaignsSynced += 1;
      }
    }

    return {
      contactsSynced: contactRows.length,
      donationsSynced: donationRows.length,
      campaignsSynced,
      quarantinedContacts,
      quarantinedOpportunities,
      quarantinedCampaigns,
      quarantined,
    };
  }
}
