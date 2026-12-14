import React from 'react';
import {
  resolveClientOperationalMode,
  type ConnectorCustodyMode,
  type ConnectorReadinessEntry,
} from '@api/domains/integrations';
import { CONNECTORS, type ConnectorSpec } from '@config/integrations/catalog';
import type { CsvPortProgressEvent } from '../csvPortProgressStore';
import { SPEC_BY_KEY } from './connectToolsV8Data';
import type { StackPlanItem } from './useConnectLauncher';
import styles from './connectToolsDrawer.module.css';
import vaultStyles from './connectorVault.module.css';

export function resolveStackPlanSpecs(items: readonly StackPlanItem[]): ConnectorSpec[] {
  return items.map((item) => {
    const existing = SPEC_BY_KEY.get(item.providerKey);
    if (existing) return existing;
    const abbr =
      item.providerName
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 2)
        .toUpperCase() || 'ML';
    return {
      key: item.providerKey,
      name: item.providerName,
      type: 'productivity',
      status: 'live',
      connect: 'import',
      auth: 'api_key',
      direction: 'inbound',
      syncs: 'Workspace records',
      add: 'Import CSV or sign in via Vault.',
      color: 'var(--ml-color-accent-gold)',
      abbr,
    };
  });
}

export function mergeCsvProgressIntoReadiness(
  base: Record<string, ConnectorReadinessEntry>,
  csvMap: Record<string, CsvPortProgressEvent>,
): Record<string, ConnectorReadinessEntry> {
  const entries = Object.entries(csvMap);
  if (entries.length === 0) return base;
  const next = { ...base };
  for (const [key, evt] of entries) {
    const prev = next[key];
    const isRunning = evt.status === 'running';
    const isFailed = evt.status === 'failed';
    const isPreviewOnly = evt.status === 'validated_preview_only' || evt.persisted === false;
    next[key] = {
      provider: key,
      operationalMode: prev?.operationalMode ?? resolveClientOperationalMode(key),
      connected: isPreviewOnly ? Boolean(prev?.connected) : !isFailed,
      status: isRunning
        ? 'syncing'
        : isFailed
          ? 'error'
          : isPreviewOnly
            ? (prev?.status ?? 'validated_preview_only')
            : 'connected',
      lastSyncedAt:
        isRunning || isPreviewOnly ? (prev?.lastSyncedAt ?? null) : new Date().toISOString(),
      reauthRequired: false,
      errorCount: isFailed ? 1 : 0,
      warningCount: 0,
      errorMessage: evt.errorMessage ?? null,
      syncedCounts: {
        ...(prev?.syncedCounts ?? {}),
        records: isPreviewOnly ? (evt.persistedRowCount ?? 0) : evt.rowsProcessed,
      },
      sourceTotals: { ...(prev?.sourceTotals ?? {}), records: evt.totalRows },
      syncRunId: evt.syncRunId ?? prev?.syncRunId ?? null,
      syncRunStatus: isRunning
        ? 'running'
        : isFailed
          ? 'failed'
          : isPreviewOnly
            ? 'validated_preview_only'
            : 'completed',
      sliceIndex: evt.sliceIndex,
      estimatedSlices: evt.totalSlices,
      quarantinedCount: evt.quarantinedCount,
      custody: evt.custody ?? prev?.custody ?? null,
      blockedReason: null,
    };
  }
  return next;
}

export interface ConnectStackPlanBannerProps {
  items: readonly StackPlanItem[];
  showAllTools: boolean;
  onToggleShowAll: () => void;
  custodyByKey: Record<string, ConnectorCustodyMode>;
}

export const ConnectStackPlanBanner: React.FC<ConnectStackPlanBannerProps> = ({
  items,
  showAllTools,
  onToggleShowAll,
  custodyByKey,
}) => {
  const mirrorCount = items.filter(
    (i) => (custodyByKey[i.providerKey] ?? i.custody) === 'mirrored',
  ).length;
  const adoptCount = items.length - mirrorCount;
  const toggleLabel = showAllTools
    ? 'Back to Your Stack Plan'
    : `Show all ${CONNECTORS.length} tools`;

  return (
    <div data-testid="connect-stack-plan-banner" className={vaultStyles.surfaceBox}>
      <div className={vaultStyles.spread}>
        <div>
          <strong className={vaultStyles.title}>Your Stack Plan</strong>
          <span className={vaultStyles.muted}>
            {` · ${items.length} tools (${mirrorCount} Live Mirror, ${adoptCount} Port & Adopt)`}
          </span>
        </div>
        <button
          type="button"
          data-testid="connect-stack-show-all-btn"
          onClick={onToggleShowAll}
          className={styles.pillBtn}
        >
          {toggleLabel}
        </button>
      </div>
      <p>
        Choose Live Mirror to keep external systems synced, or Port &amp; Adopt to migrate history
        in 20s slices.
      </p>
    </div>
  );
};
