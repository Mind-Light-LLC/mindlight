/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { encryptToken, decryptToken } from '../encryption.ts';
import {
  connectorSyncRefusal,
  ensureIntegrationConnector,
  finalizeSyncRun,
  startSyncRun,
} from '../connectorPlatform.ts';
import { ConnectorAdapter, ConnectorSyncResult } from '../connectorContract.ts';
import {
  deleteConnectorTokens,
  loadConnectorTokens,
  needsRefresh,
  saveConnectorTokens,
  type ConnectorTokens,
} from '../connectorCredentials.ts';

/**
 * BaseAdapter: Abstract base class for all CRM and Financial adapters.
 * Provides shared utilities for encryption, connector management, and sync runs.
 */
export abstract class BaseAdapter implements ConnectorAdapter {
  protected supabase: any;
  protected nonprofitId: string;
  protected provider: string = 'unknown';
  protected category: string = 'unknown';
  protected connectorId: string | null = null;

  constructor(provider: string, nonprofitId: string, supabase: any) {
    this.provider = provider;
    this.nonprofitId = nonprofitId;
    this.supabase = supabase;
  }

  /**
   * Encrypt a sensitive token using the platform's standard AES-GCM encryption.
   */
  protected async encrypt(token: string): Promise<string> {
    return await encryptToken(token);
  }

  /**
   * Decrypt a sensitive token using the platform's standard AES-GCM encryption.
   */
  protected async decrypt(encryptedToken: string): Promise<string> {
    return await decryptToken(encryptedToken);
  }

  /**
   * Save named non-OAuth credentials (an API key, a account identifier) for this
   * connector.
   *
   * Each value is encrypted individually and the bag is stored in
   * `connector_credentials.extra`. The connector row itself only moves to
   * 'connected', and carries no secret.
   */
  protected async saveCredentials(
    credentials: Record<string, any>,
    connectorOptions: Record<string, any> = {},
  ) {
    const encrypted: Record<string, string> = {};
    for (const [key, value] of Object.entries(credentials)) {
      encrypted[key] = await this.encrypt(value);
    }

    const connector = await this.ensureConnector({
      status: 'connected',
      isEnabled: true,
      ...connectorOptions,
    });

    await saveConnectorTokens(this.supabase, {
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      connectorId: connector.id,
      extra: encrypted,
    });

    this.connectorId = connector.id;
    return connector;
  }

  /**
   * The connector row a sync may run from, or a thrown error naming why not.
   *
   * Refuses only a missing row, a disabled row, `draft` and `disconnected`
   * (see `SYNCABLE_CONNECTOR_STATUSES`). A row at `error`, `degraded` or a
   * stale `syncing` is returned, because the next sync is how those get
   * repaired. Every adapter used to check `status !== 'connected'` privately,
   * which turned one failed run into a connector nothing could sync again.
   */
  protected async requireSyncableConnector(): Promise<{
    id: string;
    status: string;
    is_enabled: boolean;
    last_synced_at?: string | null;
  }> {
    const {
      data: connector,
      error,
    }: {
      data: {
        id: string;
        status: string;
        is_enabled: boolean;
        last_synced_at?: string | null;
      } | null;
      error: { message: string } | null;
    } = await this.supabase
      .from('integration_connectors')
      .select('*')
      .eq('nonprofit_id', this.nonprofitId)
      .eq('provider', this.provider)
      .maybeSingle();
    if (error) throw new Error(`${this.provider} connector lookup failed: ${error.message}`);
    const refusal = connectorSyncRefusal(connector);
    if (refusal || !connector) {
      throw new Error(`${this.provider} cannot sync: ${refusal}`);
    }
    this.connectorId = connector.id;
    return connector;
  }

  /**
   * Retrieve and decrypt the named credentials saved by `saveCredentials`.
   *
   * Throws when there is no credential row, because every caller of this is
   * about to make an authenticated request and an empty bag would fail later
   * and less legibly.
   */
  protected async getCredentials(): Promise<Record<string, any>> {
    const tokens = await loadConnectorTokens(this.supabase, this.nonprofitId, this.provider);
    const extra = tokens?.extra ?? {};
    if (!tokens || Object.keys(extra).length === 0) {
      throw new Error(`Credentials not found for ${this.provider}`);
    }

    const decrypted: Record<string, any> = {};
    for (const [key, value] of Object.entries(extra)) {
      decrypted[key] = await this.decrypt(value as string);
    }
    return decrypted;
  }

  // --- OAuth token storage -------------------------------------------------
  //
  // These replace the `auth_metadata` bag every adapter used to hand to
  // `ensureConnector`. That option was silently dropped by
  // `ensureIntegrationConnector`, so the tokens were never persisted at all and
  // the connector row still reported 'connected'. Credentials now live in
  // `connector_credentials`, which no browser role can read.

  /** Persist an OAuth token response. Takes PLAINTEXT; encryption happens inside. */
  protected async saveOAuthTokens(
    tokens: { access_token?: string; refresh_token?: string; expires_in?: number },
    extra: Record<string, unknown> = {},
  ) {
    const connector = await this.ensureConnector({
      authType: 'oauth',
      status: 'connected',
      isEnabled: true,
    });

    await saveConnectorTokens(this.supabase, {
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      connectorId: connector.id,
      accessToken: tokens.access_token ?? null,
      refreshToken: tokens.refresh_token ?? null,
      expiresIn: tokens.expires_in ?? null,
      extra,
    });

    this.connectorId = connector.id;
    return connector;
  }

  /** Decrypted tokens, or null when this org has never connected this provider. */
  protected async loadOAuthTokens(): Promise<ConnectorTokens | null> {
    return await loadConnectorTokens(this.supabase, this.nonprofitId, this.provider);
  }

  /**
   * The shared refresh dance: return the stored access token while it is still
   * good, otherwise exchange the refresh token through the provider-specific
   * `refresh` callback and store what comes back.
   *
   * Every adapter had its own copy of this, and each copy re-read a bag that was
   * always empty. One implementation means one place for the expiry skew and one
   * place that cannot forget to persist the rotated refresh token.
   */
  protected async withFreshAccessToken(
    refresh: (refreshToken: string) => Promise<{
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    }>,
  ): Promise<string> {
    const tokens = await this.loadOAuthTokens();

    if (!needsRefresh(tokens) && tokens?.accessToken) return tokens.accessToken;

    if (!tokens?.refreshToken) {
      throw new Error(
        `${this.provider} access token has expired and no refresh token is stored. ` +
          'The workspace has to authorize the connection again.',
      );
    }

    const refreshed = await refresh(tokens.refreshToken);
    if (!refreshed?.access_token) {
      throw new Error(`${this.provider} refresh returned no access token`);
    }

    await saveConnectorTokens(this.supabase, {
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      connectorId: this.connectorId,
      accessToken: refreshed.access_token,
      // A falsy refresh token leaves the stored one in place (see
      // saveConnectorTokens). Providers that do not rotate it send nothing back,
      // and overwriting with null there would disconnect the org at the next expiry.
      refreshToken: refreshed.refresh_token ?? null,
      expiresIn: refreshed.expires_in ?? null,
      extra: tokens.extra,
    });

    return refreshed.access_token;
  }

  /** Remove stored credentials. Called on disconnect so a revoked grant leaves nothing behind. */
  protected async clearCredentials(): Promise<void> {
    await deleteConnectorTokens(this.supabase, this.nonprofitId, this.provider);
  }

  /**
   * Ensure a canonical connector row exists for this nonprofit/provider.
   */
  protected async ensureConnector(options: Record<string, any> = {}) {
    const connector = await ensureIntegrationConnector(this.supabase, {
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      ...options,
    });
    this.connectorId = connector.id;
    return connector;
  }

  /**
   * Record the start of a sync run.
   */
  protected async startSyncRun(mode: 'full' | 'incremental', options: Record<string, any> = {}) {
    if (!this.connectorId) {
      const { data: conn } = await this.supabase
        .from('integration_connectors')
        .select('id')
        .eq('nonprofit_id', this.nonprofitId)
        .eq('provider', this.provider)
        .single();
      this.connectorId = conn?.id || null;
    }

    return await startSyncRun(this.supabase, {
      connectorId: this.connectorId,
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      mode,
      ...options,
    });
  }

  /**
   * Record the completion of a successful sync run.
   */
  protected async completeSyncRun(runId: string, result: ConnectorSyncResult) {
    return await finalizeSyncRun(this.supabase, {
      runId,
      connectorId: this.connectorId,
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      status: 'success',
      syncedTotals: result.synced || {},
      sourceTotals: result.sourceTotals || {},
      canonicalTotals: result.canonicalTotals || {},
      sourceFields: result.sourceFields || [],
      mappedFields: result.mappedFields || [],
      sampleRecords: result.sampleRecords || [],
      warnings: result.warnings || [],
      errors: result.errors || [],
      cursor: result.cursor || {},
    });
  }

  /**
   * Record a failed sync run.
   */
  protected async failSyncRun(runId: string, error: string) {
    return await finalizeSyncRun(this.supabase, {
      runId,
      connectorId: this.connectorId,
      nonprofitId: this.nonprofitId,
      provider: this.provider,
      status: 'failed',
      errors: [error],
    });
  }

  // Legacy aliases for backward compatibility
  protected async ensure(options: Record<string, any> = {}) {
    return this.ensureConnector(options);
  }
  protected async startRun(options: Record<string, any> = {}) {
    return this.startSyncRun('full', options);
  }
  protected async finalizeRun(runId: string, options: Record<string, any>) {
    return await finalizeSyncRun(this.supabase, {
      runId,
      connectorId: this.connectorId,
      nonprofitId: this.nonprofitId,
      ...options,
    });
  }

  // --- ConnectorAdapter Lifecycle (Standardized Signatures) ---

  abstract connect(params: Record<string, any>): Promise<any>;
  abstract disconnect(params?: Record<string, any>): Promise<any>;
  abstract getStatus(params?: Record<string, any>): Promise<any>;

  // Implementation specific sync logic
  abstract fullSync(params: Record<string, any>): Promise<ConnectorSyncResult>;
  abstract incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult>;

  /**
   * Standardized timestamp generator
   */
  protected now(): string {
    return new Date().toISOString();
  }
}
