import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { integrationsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';

/** Connector rows that count as connected for workspace truth states. */
const CONNECTED_STATUSES = new Set(['connected', 'syncing', 'degraded', 'failed', 'error']);

/**
 * Providers that hold donor records, as opposed to accounting or banking ones.
 * Keyed on the normalized provider string the connector platform stores.
 */
const DONOR_PLATFORM_PROVIDERS = new Set([
  'salesforce',
  'little_green_light',
  'bloomerang',
  'donorperfect',
  'kindful',
  'neon',
  'blackbaud',
  'hubspot',
  'keela',
  'virtuous',
]);

export interface ConnectorRow {
  provider?: string | null;
  status?: string | null;
}

export interface UseConnectorRowsResult {
  rows: ConnectorRow[];
  /** The org's books are wired up through the canonical connector rows. */
  quickbooksConnected: boolean;
  /**
   * Whether the org's DONOR system of record is wired up, which is a different
   * question from whether its books are. Money In needs it to tell a live rail
   * that has carried nothing yet apart from one that was never set up.
   */
  donorPlatformConnected: boolean;
  refetch: () => Promise<void>;
}

const EMPTY_ROWS: ConnectorRow[] = [];
const STALE_MS = 5 * 60 * 1000;

const isConnected = (row: ConnectorRow) => CONNECTED_STATUSES.has(String(row.status));

/**
 * The `integration_connectors` rows for a workspace, on the query cache since
 * D1.8e. Until then `useFinancialsLogic` read them in an effect on every mount.
 * A read that fails reports no rows, as the effect version did: connector truth
 * is a hint for empty states, never something the tab should refuse to paint.
 */
export const useConnectorRows = (
  nonprofitId: string | undefined | null,
): UseConnectorRowsResult => {
  const enabled = Boolean(nonprofitId);

  const query = useQuery({
    queryKey: queryKeys.integrations.connectors(nonprofitId),
    queryFn: async () => {
      const { data } = await integrationsApi.listConnectorRows(nonprofitId as string);
      return Array.isArray(data) ? (data as ConnectorRow[]) : EMPTY_ROWS;
    },
    enabled,
    staleTime: STALE_MS,
    retry: false,
  });

  const rows = query.data ?? EMPTY_ROWS;

  const flags = useMemo(
    () => ({
      quickbooksConnected: rows.some((row) => row.provider === 'quickbooks' && isConnected(row)),
      donorPlatformConnected: rows.some(
        (row) => DONOR_PLATFORM_PROVIDERS.has(String(row.provider ?? '')) && isConnected(row),
      ),
    }),
    [rows],
  );

  return {
    rows,
    ...flags,
    refetch: async () => {
      if (!enabled) return;
      await query.refetch();
    },
  };
};
