/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * VaultBrowserAdapter: stores encrypted portal credentials for `browser_login`
 * connectors in the exact org-envelope format `philBrowser/vault.ts` decrypts,
 * and enqueues `browser_task` jobs for `phil-job-worker` on sync.
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { ConnectorAdapter, ConnectorSyncResult } from '../connectorContract.ts';
import { deleteConnectorTokens, saveConnectorTokens } from '../connectorCredentials.ts';
import { normalizeProviderKey } from '../connectorGovernance.ts';
import { connectorSyncRefusal, ensureIntegrationConnector } from '../connectorPlatform.ts';
import { encryptForOrg } from '../orgEnvelopeCrypto.ts';
import { createOrgKeyStore } from '../orgEnvelopeStore.ts';
import { buildBrowser2faResumeJob } from '../philBrowser/resume.ts';
import { BROWSER_TASK_KIND } from '../philBrowser/types.ts';
import {
  CONNECTOR_SETUP_CATALOG,
  type ConnectorCatalogEntry,
} from '../philV3/agent/connectorSetupCatalog.ts';

const FALLBACK_SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface VaultBrowserAdapterOptions {
  domain?: string;
  providerName?: string;
  encrypt?: (nonprofitId: string, plaintext: string) => Promise<string>;
}

export interface VaultBrowserSyncResult extends ConnectorSyncResult {
  ok: true;
  queued: true;
  jobId: string;
  provider: string;
  siteId: string;
  resumed?: boolean;
}

function asTrimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Find a known catalog connector whose auth mode is `browser_login`. */
export function findBrowserLoginCatalogEntry(provider: string): ConnectorCatalogEntry | null {
  const cleaned = provider.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  const slug = cleaned.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const compact = cleaned.replace(/[^a-z0-9]+/g, '');
  for (const entry of CONNECTOR_SETUP_CATALOG) {
    if (entry.authMode !== 'browser_login') continue;
    if (
      entry.providerKey === cleaned ||
      entry.providerKey === slug ||
      entry.providerKey === compact ||
      entry.aliases.includes(cleaned) ||
      entry.aliases.includes(slug)
    ) {
      return entry;
    }
  }
  return null;
}

/** True when a connect-provider payload explicitly requests browser-login vault storage. */
export function isBrowserLoginConnectRequest(
  provider: string,
  body: Record<string, unknown>,
): boolean {
  const method = asTrimmed(body.authMethod ?? body.auth_method ?? body.authMode).toLowerCase();
  if (method === 'browser_login') return true;
  if (!findBrowserLoginCatalogEntry(provider)) return false;
  const hasUsername = asTrimmed(body.username).length > 0;
  const hasApiUser = asTrimmed(body.apiUser).length > 0;
  return hasUsername && !hasApiUser;
}

function normalizeDomain(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  }
}

function maskUsername(username: string): string {
  const trimmed = username.trim();
  const at = trimmed.indexOf('@');
  if (at > 1) return `${trimmed[0]}***${trimmed.slice(at)}`;
  if (trimmed.length <= 2) return '***';
  return `${trimmed.slice(0, 2)}***`;
}

function extractCredentials(params: Record<string, unknown>): {
  username: string;
  password: string;
} {
  let username = asTrimmed(params.username ?? params.email);
  let password = typeof params.password === 'string' ? params.password : '';
  if (!password && typeof params.apiKey === 'string' && params.apiKey.includes(':')) {
    const rawKey = params.apiKey;
    if (username && rawKey.startsWith(`${username}:`)) password = rawKey.slice(username.length + 1);
    else {
      const colon = rawKey.indexOf(':');
      if (colon > 0) {
        if (!username) username = rawKey.slice(0, colon).trim();
        password = rawKey.slice(colon + 1);
      }
    }
  }
  return { username, password: password.trim() };
}

function toPortalKey(provider: string): string {
  const slug = normalizeProviderKey(provider)
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug.slice(0, 40) || 'portal';
}

function validUuidOrFallback(value: unknown, fallback: unknown): string {
  const first = asTrimmed(value);
  if (UUID_RE.test(first)) return first;
  const second = asTrimmed(fallback);
  return UUID_RE.test(second) ? second : FALLBACK_SYSTEM_USER_ID;
}

export class VaultBrowserAdapter implements ConnectorAdapter {
  private readonly provider: string;
  private readonly nonprofitId: string;
  private readonly supabase: SupabaseClient;
  private readonly defaultDomain: string;
  private readonly providerName: string;
  private readonly encryptSecret: (nonprofitId: string, plaintext: string) => Promise<string>;

  constructor(
    provider: string,
    nonprofitId: string,
    supabase: SupabaseClient,
    options: VaultBrowserAdapterOptions = {},
  ) {
    const entry = findBrowserLoginCatalogEntry(provider);
    this.provider = entry?.providerKey ?? normalizeProviderKey(provider);
    this.nonprofitId = nonprofitId;
    this.supabase = supabase;
    this.defaultDomain = normalizeDomain(
      options.domain ?? entry?.domain ?? `${this.provider.replace(/_/g, '')}.com`,
    );
    this.providerName = options.providerName ?? entry?.providerName ?? this.provider;
    const keys = createOrgKeyStore(supabase);
    this.encryptSecret = options.encrypt ?? ((npId, plain) => encryptForOrg(keys, npId, plain));
  }

  async connect(params: Record<string, unknown>): Promise<Record<string, unknown>> {
    const { username, password } = extractCredentials(params);
    if (!username || !password) {
      throw new Error(`username and password are required to connect ${this.provider}`);
    }
    const domain = normalizeDomain(asTrimmed(params.domain)) || this.defaultDomain;
    const userId = asTrimmed(params.userId) || null;
    const encryptedUsername = await this.encryptSecret(this.nonprofitId, username);
    const encryptedPassword = await this.encryptSecret(this.nonprofitId, password);

    const accountMetadata: Record<string, unknown> = {
      auth_method: 'browser_login',
      allowed_host: domain,
      domain,
      username_hint: maskUsername(username),
      ...(userId ? { connected_by: userId } : {}),
      ...(isRecord(params.computerPermissions)
        ? { computer_permissions: params.computerPermissions }
        : {}),
    };

    const connector = await ensureIntegrationConnector(this.supabase, {
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      authType: 'browser_login',
      status: 'connected',
      isEnabled: true,
      accountMetadata,
      settings: { auth_method: 'browser_login', domain },
      createdBy: userId && UUID_RE.test(userId) ? userId : null,
    });

    await saveConnectorTokens(this.supabase, {
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      connectorId: String(connector.id),
      extra: {
        username: encryptedUsername,
        password: encryptedPassword,
      },
    });

    return {
      ok: true,
      connected: true,
      provider: this.provider,
      connectorId: String(connector.id),
      status: 'connected',
      auth_method: 'browser_login',
      domain,
    };
  }

  async fullSync(params: Record<string, unknown>): Promise<VaultBrowserSyncResult> {
    return await this.enqueueBrowserSync(params);
  }

  async incrementalSync(params: Record<string, unknown>): Promise<VaultBrowserSyncResult> {
    return await this.enqueueBrowserSync(params);
  }

  async disconnect(): Promise<Record<string, unknown>> {
    await deleteConnectorTokens(this.supabase, this.nonprofitId, this.provider);
    await this.supabase
      .from('integration_connectors')
      .update({
        status: 'disconnected',
        is_enabled: false,
        updated_at: new Date().toISOString(),
      })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider);

    await this.supabase
      .from('phil_browser_sites')
      .update({ status: 'paused', updated_at: new Date().toISOString() })
      .eq('nonprofit_id', this.nonprofitId)
      .eq('portal_key', toPortalKey(this.provider))
      .is('deleted_at', null);

    return { ok: true, disconnected: true, provider: this.provider };
  }

  async getStatus(): Promise<Record<string, unknown>> {
    const { data, error } = await this.supabase
      .from('integration_connectors')
      .select('id, status, is_enabled, auth_type, last_synced_at, account_metadata')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .maybeSingle();
    if (error) throw new Error(`${this.provider} status lookup failed: ${error.message}`);
    const row = isRecord(data) ? data : null;
    const status = typeof row?.status === 'string' ? row.status : 'not_connected';
    return {
      provider: this.provider,
      connectorId: typeof row?.id === 'string' ? row.id : null,
      connected: status === 'connected' && row?.is_enabled === true,
      status,
      auth_method: 'browser_login',
      domain: this.defaultDomain,
      lastSyncedAt: typeof row?.last_synced_at === 'string' ? row.last_synced_at : null,
    };
  }

  private async ensureBrowserSite(connectorId: string, userId: string): Promise<string> {
    const portalKey = toPortalKey(this.provider);
    const existing = await this.supabase
      .from('phil_browser_sites')
      .select('id, credential_ref, status')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('portal_key', portalKey)
      .is('deleted_at', null)
      .maybeSingle();
    if (existing.error)
      throw new Error(`phil_browser_sites lookup failed: ${existing.error.message}`);
    if (isRecord(existing.data) && typeof existing.data.id === 'string') {
      if (existing.data.credential_ref !== connectorId || existing.data.status !== 'active') {
        const upd = await this.supabase
          .from('phil_browser_sites')
          .update({
            credential_ref: connectorId,
            status: 'active',
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.data.id)
          .eq('nonprofit_id', this.nonprofitId);
        if (upd.error) throw new Error(`phil_browser_sites update failed: ${upd.error.message}`);
      }
      return existing.data.id;
    }
    const ins = await this.supabase
      .from('phil_browser_sites')
      .insert({
        nonprofit_id: this.nonprofitId,
        portal_key: portalKey,
        mode_ceiling: 'read',
        credential_ref: connectorId,
        status: 'active',
        connected_by: userId,
      })
      .select('id')
      .single();
    if (ins.error || !isRecord(ins.data) || typeof ins.data.id !== 'string') {
      throw new Error(
        `phil_browser_sites insert failed: ${ins.error?.message ?? 'missing site id'}`,
      );
    }
    return ins.data.id;
  }

  private async enqueueBrowserSync(
    params: Record<string, unknown>,
  ): Promise<VaultBrowserSyncResult> {
    const { data: connector, error } = await this.supabase
      .from('integration_connectors')
      .select('id, status, is_enabled, created_by, account_metadata')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .maybeSingle();
    if (error) throw new Error(`${this.provider} connector lookup failed: ${error.message}`);
    const row = isRecord(connector)
      ? (connector as {
          id: string;
          status: string;
          is_enabled: boolean;
          created_by?: string | null;
          account_metadata?: Record<string, unknown>;
        })
      : null;
    const refusal = connectorSyncRefusal(row);
    if (refusal || !row) throw new Error(`${this.provider} cannot sync: ${refusal}`);

    const userId = validUuidOrFallback(params.userId, row.created_by);
    const metaDomain = isRecord(row.account_metadata) ? asTrimmed(row.account_metadata.domain) : '';
    const domain =
      normalizeDomain(asTrimmed(params.domain)) ||
      normalizeDomain(metaDomain) ||
      this.defaultDomain;
    const startUrl = asTrimmed(params.startUrl) || `https://${domain}`;
    const goal =
      asTrimmed(params.goal) || `Sign in to ${this.providerName} and sync records into Mind Light`;
    const siteId = await this.ensureBrowserSite(row.id, userId);

    const twoFactorCode = asTrimmed(params.twoFactorCode);
    const jobRow = twoFactorCode
      ? buildBrowser2faResumeJob({
          nonprofitId: this.nonprofitId,
          userId,
          siteId,
          startUrl,
          goal,
          twoFactorCode,
          workItemId: asTrimmed(params.workItemId) || null,
          sessionId: asTrimmed(params.sessionId) || null,
          sourceJobId: asTrimmed(params.sourceJobId) || null,
          provider: this.provider,
        })
      : {
          nonprofit_id: this.nonprofitId,
          user_id: userId,
          job_type: BROWSER_TASK_KIND,
          status: 'pending' as const,
          lane: 'worker' as const,
          payload: {
            site_id: siteId,
            start_url: startUrl,
            goal,
            mode: 'read',
            provider: this.provider,
          },
          idempotency_key: `browser_sync:${this.nonprofitId}:${this.provider}:${Date.now()}`,
          max_attempts: 2,
        };
    if (!jobRow) throw new Error('Invalid verification code format for browser task resume');

    const ins = await this.supabase.from('phil_jobs').insert(jobRow).select('id').single();
    if (ins.error || !isRecord(ins.data) || typeof ins.data.id !== 'string') {
      throw new Error(
        `phil_jobs enqueue failed for ${this.provider}: ${ins.error?.message ?? 'missing job id'}`,
      );
    }
    return {
      ok: true,
      queued: true,
      jobId: ins.data.id,
      provider: this.provider,
      connectorId: row.id,
      runId: ins.data.id,
      siteId,
      ...(twoFactorCode ? { resumed: true } : {}),
    };
  }
}
