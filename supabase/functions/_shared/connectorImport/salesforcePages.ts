/**
 * Salesforce 200k-row chunked continuation source (Edge / Deno runtime).
 *
 * Refreshes/loads OAuth tokens via `loadConnectorTokens`, queries upfront
 * `source_totals` on slice 0, walks `campaigns` -> `contacts` -> `opportunities`
 * via `nextRecordsUrl` (2,000 rows/page), and delegates page persistence to
 * `salesforceRows.ts`. No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { RowContext } from '../adapters/mappers/rows.ts';
import { loadConnectorTokens, needsRefresh, saveConnectorTokens } from '../connectorCredentials.ts';
import { assertAllowedConnectorBaseUrl } from '../connectors/dynamicSpecRegistry.ts';
import { decideRetry, parseRetryAfter } from '../connectors/runtime/retry.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import {
  writeSalesforceCampaignBatch,
  writeSalesforceContactBatch,
  writeSalesforceOpportunityBatch,
} from './salesforceRows.ts';
import {
  type ChunkedConnectorSliceSource,
  type ChunkedSlicePageInput,
  type ChunkedSlicePageOutcome,
  ConnectorAuthError,
  type ImportCursor,
  type QuarantinedRecord,
  RateLimitRetryError,
} from './types.ts';

const SF_TOKEN_URL = 'https://login.salesforce.com/services/oauth2/token';
export const SF_BATCH_SIZE = 2000;

export type SfSend = (url: string, init: RequestInit) => Promise<Response>;

export interface SalesforcePageDeps {
  request?: SfSend;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxWaitMs?: number;
  resolveAuth?: (
    nonprofitId: string,
    connectorId: string,
  ) => Promise<{ instanceUrl: string; accessToken: string }>;
}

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

const soqlPath = (q: string): string =>
  `/services/data/v59.0/query?q=${encodeURIComponent(q.replace(/\s+/g, ' ').trim())}`;

const PHASE_SOQL: Readonly<Record<'campaigns' | 'contacts' | 'opportunities', string>> = {
  campaigns: soqlPath(
    'SELECT Id, Name, IsActive, LastModifiedDate FROM Campaign ORDER BY LastModifiedDate DESC',
  ),
  contacts: soqlPath(
    'SELECT Id, FirstName, LastName, Email, Phone, MailingStreet, MailingCity, MailingState, MailingPostalCode, LastModifiedDate FROM Contact ORDER BY LastModifiedDate DESC',
  ),
  opportunities: soqlPath(
    'SELECT Id, Name, Amount, StageName, CloseDate, LastModifiedDate, CampaignId, Campaign.Name, AccountId, Account.Name FROM Opportunity ORDER BY LastModifiedDate DESC',
  ),
};

async function loadLiveSalesforceAuth(
  client: SupabaseClient,
  nonprofitId: string,
  connectorId: string,
  send: SfSend,
): Promise<{ instanceUrl: string; accessToken: string }> {
  const { data: connRow } = await client
    .from('integration_connectors')
    .select('account_metadata')
    .eq('id', connectorId)
    .eq('nonprofit_id', nonprofitId)
    .maybeSingle();
  const rawInstance = str(asObj(asObj(connRow).account_metadata).instance_url);
  if (!rawInstance) {
    throw new ConnectorAuthError('salesforce', 401, 'Salesforce instance URL is missing');
  }
  const baseUrl = assertAllowedConnectorBaseUrl(rawInstance).origin;

  const tokens = await loadConnectorTokens(client, nonprofitId, 'salesforce');
  if (!tokens) {
    throw new ConnectorAuthError('salesforce', 401, 'No Salesforce OAuth credentials stored');
  }
  if (!needsRefresh(tokens) && tokens.accessToken) {
    return { instanceUrl: baseUrl, accessToken: tokens.accessToken };
  }
  if (!tokens.refreshToken) {
    throw new ConnectorAuthError(
      'salesforce',
      401,
      'Salesforce access token expired without refresh token',
    );
  }
  const clientId = Deno.env.get('SALESFORCE_CLIENT_ID') ?? '';
  const clientSecret = Deno.env.get('SALESFORCE_CLIENT_SECRET') ?? '';
  const resp = await send(SF_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokens.refreshToken,
    }),
  });
  const body = asObj(await resp.json().catch(() => ({})));
  const freshAccess = str(body.access_token);
  if (!resp.ok || !freshAccess) {
    throw new ConnectorAuthError(
      'salesforce',
      resp.status || 401,
      str(body.error_description) ?? 'Salesforce token refresh failed',
    );
  }
  await saveConnectorTokens(client, {
    nonprofitId,
    provider: 'salesforce',
    connectorId,
    accessToken: freshAccess,
    refreshToken: str(body.refresh_token) ?? null,
    expiresIn: 3600,
    extra: tokens.extra,
  });
  return { instanceUrl: baseUrl, accessToken: freshAccess };
}

export function createSalesforceSliceSource(
  client: SupabaseClient,
  deps: SalesforcePageDeps = {},
): ChunkedConnectorSliceSource {
  const send: SfSend = deps.request ?? ((url, init) => fetchNoRedirect(url, init));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const maxWaitMs = deps.maxWaitMs ?? 5_000;

  async function sfGetJson(
    instanceUrl: string,
    relativeOrNextUrl: string,
    accessToken: string,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const resolved = new URL(relativeOrNextUrl, instanceUrl);
    if (resolved.origin !== new URL(instanceUrl).origin) {
      throw new Error(`Salesforce continuation host mismatch: ${resolved.origin}`);
    }
    for (let attempt = 1; ; attempt += 1) {
      if (signal.aborted) throw new Error('Salesforce import slice ran out of time');
      const resp = await send(resolved.toString(), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'Sforce-Query-Options': `batchSize=${SF_BATCH_SIZE}`,
        },
      });
      if (resp.ok) return asObj(await resp.json());
      const retryAfter = parseRetryAfter(resp.headers.get('Retry-After'), now());
      await resp.body?.cancel();
      if (resp.status === 401 || resp.status === 403) {
        throw new ConnectorAuthError('salesforce', resp.status);
      }
      const decision = decideRetry({ status: resp.status, attempt, retryAfter });
      if (resp.status === 429 && decision.delayMs > maxWaitMs) {
        throw new RateLimitRetryError('salesforce', decision.delayMs);
      }
      if (!decision.retry || decision.delayMs > maxWaitMs) {
        throw new Error(`Salesforce answered ${resp.status} on ${resolved.pathname}`);
      }
      await sleep(decision.delayMs);
    }
  }

  const getAuth = (nonprofitId: string, connectorId: string) =>
    deps.resolveAuth
      ? deps.resolveAuth(nonprofitId, connectorId)
      : loadLiveSalesforceAuth(client, nonprofitId, connectorId, send);

  return {
    provider: 'salesforce',

    async fetchManifest({ nonprofitId, connectorId, signal }) {
      const { instanceUrl, accessToken } = await getAuth(nonprofitId, connectorId);
      const [campBody, contBody, oppBody] = await Promise.all([
        sfGetJson(instanceUrl, soqlPath('SELECT COUNT() FROM Campaign'), accessToken, signal),
        sfGetJson(instanceUrl, soqlPath('SELECT COUNT() FROM Contact'), accessToken, signal),
        sfGetJson(
          instanceUrl,
          soqlPath('SELECT COUNT(Id), SUM(Amount) total FROM Opportunity'),
          accessToken,
          signal,
        ),
      ]);
      const campaigns = Math.max(0, Math.floor(Number(campBody.totalSize ?? 0) || 0));
      const contacts = Math.max(0, Math.floor(Number(contBody.totalSize ?? 0) || 0));
      const aggRow = asObj((Array.isArray(oppBody.records) ? oppBody.records : [])[0]);
      const opportunities = Math.max(
        0,
        Math.floor(Number(aggRow.expr0 ?? oppBody.totalSize ?? 0) || 0),
      );
      const rawTotal = Number(aggRow.total ?? 0);
      const opportunityAmount = Number.isFinite(rawTotal) ? Math.round(rawTotal * 100) / 100 : 0;
      const estimatedSlices = Math.max(
        1,
        Math.ceil((campaigns + contacts + opportunities) / (SF_BATCH_SIZE * 5)),
      );
      return {
        sourceTotals: {
          campaigns,
          contacts,
          opportunities,
          donations: opportunities,
          opportunity_amount: opportunityAmount,
        },
        estimatedSlices,
      };
    },

    async processPage(input: ChunkedSlicePageInput): Promise<ChunkedSlicePageOutcome> {
      const { nonprofitId, connectorId, runId, cursor, nowIso, signal } = input;
      const { instanceUrl, accessToken } = await getAuth(nonprofitId, connectorId);
      const phase =
        cursor.phase === 'campaigns' ||
        cursor.phase === 'contacts' ||
        cursor.phase === 'opportunities'
          ? cursor.phase
          : 'campaigns';
      const pathOrNext = cursor.cursor ? cursor.cursor : PHASE_SOQL[phase];
      const body = await sfGetJson(instanceUrl, pathOrNext, accessToken, signal);
      const records = Array.isArray(body.records) ? body.records : [];
      const nextRecordsUrl = body.done === true ? null : (str(body.nextRecordsUrl) ?? null);
      const ctx: RowContext = { nonprofitId, connectorId, runId, now: nowIso };

      let countsDelta: ChunkedSlicePageOutcome['countsDelta'] = {};
      let amountDelta = 0;
      let quarantined: QuarantinedRecord[] = [];

      if (phase === 'campaigns') {
        const out = await writeSalesforceCampaignBatch(
          client,
          nonprofitId,
          connectorId,
          nowIso,
          records,
        );
        countsDelta = { campaigns: out.written };
        quarantined = out.quarantined;
      } else if (phase === 'contacts') {
        const out = await writeSalesforceContactBatch(client, ctx, records);
        countsDelta = { donors: out.written };
        quarantined = out.quarantined;
      } else {
        const out = await writeSalesforceOpportunityBatch(client, ctx, records);
        countsDelta = { gifts: out.written };
        amountDelta = out.amountDelta;
        quarantined = out.quarantined;
      }

      let nextCursor: ImportCursor | null = null;
      if (nextRecordsUrl) {
        nextCursor = { phase, page: cursor.page + 1, cursor: nextRecordsUrl };
      } else if (phase === 'campaigns') {
        nextCursor = { phase: 'contacts', page: 0, cursor: null };
      } else if (phase === 'contacts') {
        nextCursor = { phase: 'opportunities', page: 0, cursor: null };
      }

      return { nextCursor, countsDelta, amountDelta, quarantined };
    },
  };
}
