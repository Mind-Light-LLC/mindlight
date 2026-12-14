import type { ConnectorWriteCapableAdapter } from './connectorWriteContract.ts';

export type ConnectorMode = 'full' | 'incremental' | 'webhook' | 'dry_run';

export type ConnectorStatus =
  'draft' | 'connected' | 'syncing' | 'disconnected' | 'degraded' | 'error';

export type CertificationStatus =
  'draft' | 'internal_verified' | 'pilot_verified' | 'production_verified' | 'degraded';

export interface ConnectorSyncContext {
  nonprofitId: string;
  provider: string;
  connectorId?: string | null;
  cursor?: Record<string, any> | null;
  mode?: ConnectorMode;
  mappingVersion?: string;
  sampleLimit?: number;
  fullSync?: boolean;
  dryRun?: boolean;
}

export interface ConnectorSyncResult {
  provider: string;
  connectorId?: string | null;
  runId?: string | null;
  synced?: Record<string, number>;
  sourceTotals?: Record<string, number>;
  canonicalTotals?: Record<string, number>;
  sourceFields?: string[];
  mappedFields?: string[];
  sampleRecords?: Record<string, any>[];
  cursor?: Record<string, any> | null;
  warnings?: Array<Record<string, any> | string>;
  errors?: Array<Record<string, any> | string>;
  reconciliation?: Record<string, any>;
  driftSignals?: Array<Record<string, any>>;
}

export interface ConnectorAdapter {
  connect: (params: Record<string, any>) => Promise<any>;
  completeProviderAuth?: (params: Record<string, any>) => Promise<any>;
  discoverSchema?: (params: Record<string, any>) => Promise<any>;
  fullSync: (params: Record<string, any>) => Promise<ConnectorSyncResult>;
  incrementalSync: (params: Record<string, any>) => Promise<ConnectorSyncResult>;
  handleWebhook?: (params: Record<string, any>) => Promise<any>;
  normalizeBatch?: (params: Record<string, any>) => Promise<any>;
  reconcile?: (params: Record<string, any>) => Promise<any>;
  disconnect: (params?: Record<string, any>) => Promise<any>;
  getStatus: (params?: Record<string, any>) => Promise<any>;
  /**
   * Push a record OUT to the provider. Optional, and absent on most adapters:
   * ten of the thirteen connectors are read-only today.
   *
   * The signature is deliberately NOT `(params: Record<string, any>)` like the
   * rest of this interface. A write only ever runs from a governed
   * `ConnectorWritePlan` produced by `connectorWriteDispatch`, so taking a loose
   * bag here would reopen the door this contract exists to close. See
   * `connectorWriteContract.ts`.
   */
  writeRecord?: ConnectorWriteCapableAdapter['writeRecord'];
}
