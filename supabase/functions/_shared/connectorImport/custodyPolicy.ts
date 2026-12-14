/**
 * Connector record custody policy (`mirrored`, `adopted`, `archived_source`).
 *
 * Stored in `integration_connectors.settings.custody_mode`:
 * - `mirrored`: vendor remains source of truth (default for financial feeds
 *   `quickbooks`, `plaid`, `stripe`, `ramp`, `brex`, `financialedge`); re-syncs
 *   update canonical rows while preserving `raw_data._mindlight_overlays`.
 * - `adopted`: Mindlight owns the imported operational record; scheduled
 *   background sweeps stage incoming vendor deltas into `account_metadata`
 *   instead of overwriting adopted records unless `forceOverwrite === true`.
 * - `archived_source`: cutover complete; automated background sweeps are
 *   refused so the post-cutover record stays frozen against vendor drift.
 *
 * No `any`. No em dashes.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { getProviderDefinition, normalizeProviderKey } from '../connectorGovernance.ts';
import { ensureIntegrationConnector, getIntegrationConnector } from '../connectorPlatform.ts';

export const CONNECTOR_CUSTODY_MODES = ['mirrored', 'adopted', 'archived_source'] as const;

export type ConnectorCustodyMode = (typeof CONNECTOR_CUSTODY_MODES)[number];

const FINANCIAL_MIRROR_DEFAULTS: ReadonlySet<string> = new Set([
  'quickbooks',
  'plaid',
  'stripe',
  'ramp',
  'brex',
  'financialedge',
  'financial_edge',
  'fenxt',
]);

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function isConnectorCustodyMode(value: unknown): value is ConnectorCustodyMode {
  return value === 'mirrored' || value === 'adopted' || value === 'archived_source';
}

export function isMirroredFinancialProvider(provider: string): boolean {
  const key = normalizeProviderKey(provider) || provider.trim().toLowerCase();
  return FINANCIAL_MIRROR_DEFAULTS.has(key);
}

export function defaultCustodyModeForProvider(
  provider: string,
  options: { porting?: boolean } = {},
): ConnectorCustodyMode {
  if (isMirroredFinancialProvider(provider)) return 'mirrored';
  return options.porting === true ? 'adopted' : 'mirrored';
}

export function resolveConnectorCustodyMode(
  settings: unknown,
  provider: string,
  options: { porting?: boolean } = {},
): ConnectorCustodyMode {
  const raw = asRecord(settings).custody_mode;
  if (isConnectorCustodyMode(raw)) return raw;
  return defaultCustodyModeForProvider(provider, options);
}

export interface CustodyWriteDecision {
  action: 'allow_write' | 'stage_adopted_delta' | 'refuse_archived';
  custodyMode: ConnectorCustodyMode;
  reason?: string;
}

export function evaluateCustodyWritePolicy(input: {
  custodyMode: ConnectorCustodyMode;
  isScheduledSweep?: boolean;
  forceOverwrite?: boolean;
}): CustodyWriteDecision {
  const { custodyMode, isScheduledSweep = false, forceOverwrite = false } = input;
  if (custodyMode === 'archived_source' && !forceOverwrite) {
    return {
      action: 'refuse_archived',
      custodyMode,
      reason:
        'Connector is in archived_source custody; automated background sweeps are frozen after cutover.',
    };
  }
  if (custodyMode === 'adopted' && isScheduledSweep && !forceOverwrite) {
    return {
      action: 'stage_adopted_delta',
      custodyMode,
      reason:
        'Connector is in adopted custody; incoming vendor deltas were staged as non-destructive metadata without overwriting Mindlight records.',
    };
  }
  return { action: 'allow_write', custodyMode };
}

/**
 * Preserve Mindlight-owned overlay annotations (`_mindlight_overlays`) across
 * `mirrored` or forced vendor re-syncs.
 */
export function mergeMindlightOverlays(
  incomingRawData: unknown,
  existingRawData: unknown,
): Record<string, unknown> {
  const incoming = { ...asRecord(incomingRawData) };
  if (incoming._mindlight_overlays !== undefined) return incoming;
  const existingOverlays = asRecord(existingRawData)._mindlight_overlays;
  if (
    existingOverlays !== null &&
    typeof existingOverlays === 'object' &&
    !Array.isArray(existingOverlays) &&
    Object.keys(existingOverlays as Record<string, unknown>).length > 0
  ) {
    incoming._mindlight_overlays = existingOverlays;
  }
  return incoming;
}

export interface StagedVendorDeltaSummary {
  detected_at: string;
  provider: string;
  custody_mode: 'adopted';
  counts: Record<string, number>;
  sample_external_ids: string[];
  message: string;
}

export function buildStagedVendorDeltaSummary(input: {
  provider: string;
  detectedAt: string;
  counts: Record<string, number>;
  externalIds: readonly string[];
}): StagedVendorDeltaSummary {
  const cleanCounts: Record<string, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(input.counts)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      cleanCounts[k] = v;
      total += v;
    }
  }
  return {
    detected_at: input.detectedAt,
    provider: input.provider,
    custody_mode: 'adopted',
    counts: cleanCounts,
    sample_external_ids: input.externalIds.filter(Boolean).slice(0, 25),
    message:
      `Staged ${total} incoming ${input.provider} vendor record(s) for review without ` +
      'overwriting adopted Mindlight records.',
  };
}

export interface SetConnectorCustodyInput {
  nonprofitId: string;
  provider: string;
  custodyMode: ConnectorCustodyMode;
  userId?: string | null;
  nowIso?: string;
}

export async function setConnectorCustodyMode(
  supabase: Pick<SupabaseClient, 'from'>,
  input: SetConnectorCustodyInput,
): Promise<{
  connectorId: string;
  provider: string;
  custodyMode: ConnectorCustodyMode;
  updatedAt: string;
}> {
  const nonprofitId = input.nonprofitId.trim();
  const rawProvider = input.provider.trim().toLowerCase();
  const provider =
    rawProvider === 'monday.com' ? 'monday' : normalizeProviderKey(rawProvider) || rawProvider;
  if (!nonprofitId || !provider) {
    throw new Error('nonprofitId and provider are required to set connector custody mode');
  }
  if (!isConnectorCustodyMode(input.custodyMode)) {
    throw new Error(`Invalid custody mode: ${String(input.custodyMode)}`);
  }

  const updatedAt = input.nowIso ?? new Date().toISOString();
  const existing = await getIntegrationConnector(supabase, nonprofitId, provider);
  const existingObj = asRecord(existing);
  const nextSettings: Record<string, unknown> = {
    ...asRecord(existingObj.settings),
    custody_mode: input.custodyMode,
    custody_updated_at: updatedAt,
    ...(input.userId ? { custody_updated_by: input.userId } : {}),
  };

  if (typeof existingObj.id === 'string' && existingObj.id) {
    const { error } = await supabase
      .from('integration_connectors')
      .update({ settings: nextSettings, updated_at: updatedAt })
      .eq('id', existingObj.id)
      .eq('nonprofit_id', nonprofitId);
    if (error) {
      throw new Error(`Failed to update custody mode for ${provider}: ${error.message}`);
    }
    return {
      connectorId: existingObj.id,
      provider,
      custodyMode: input.custodyMode,
      updatedAt,
    };
  }

  const def = getProviderDefinition(provider);
  const created = await ensureIntegrationConnector(supabase, {
    nonprofitId,
    provider,
    category: def.category,
    authType: def.authType,
    status: 'draft',
    settings: nextSettings,
  });
  return {
    connectorId: String(asRecord(created).id ?? ''),
    provider,
    custodyMode: input.custodyMode,
    updatedAt,
  };
}
