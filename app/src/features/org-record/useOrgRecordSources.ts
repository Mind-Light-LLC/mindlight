import { useEffect, useState } from 'react';
import { integrationsApi, listLibraryItems, type LibraryItem } from '@api';

/** Books connectors. Giving-rail Stripe is not money in the day-one record. */
const ACCOUNTING_PROVIDERS = new Set(['quickbooks', 'financialedge']);

export interface OrgRecordSources {
  moneyConnected: boolean;
  ownedFileCount: number;
  loading: boolean;
}

function isOwnedFile(item: LibraryItem): boolean {
  return item.kind === 'workspace_file' || item.kind === 'program_artifact';
}

export function moneyConnectedFromProviders(
  entries: readonly { provider: string; connected: boolean }[],
): boolean {
  return entries.some(
    (entry) => ACCOUNTING_PROVIDERS.has(entry.provider.trim().toLowerCase()) && entry.connected,
  );
}

export function ownedFileCountFromLibrary(items: readonly LibraryItem[]): number {
  return items.filter(isOwnedFile).length;
}

/**
 * Extra Org Record reads that Home's Trail model does not already hold:
 * accounting connector status, and files the org owns (not chat residue).
 */
export function useOrgRecordSources(nonprofitId: string): OrgRecordSources {
  const [moneyConnected, setMoneyConnected] = useState(false);
  const [ownedFileCount, setOwnedFileCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const trimmed = nonprofitId?.trim() ?? '';
    let alive = true;
    if (!trimmed) {
      setMoneyConnected(false);
      setOwnedFileCount(0);
      setLoading(false);
      return () => {
        alive = false;
      };
    }
    setLoading(true);
    void Promise.all([
      integrationsApi.getNormalizedConnectorStatus(trimmed),
      listLibraryItems(trimmed),
    ]).then(([connectors, library]) => {
      if (!alive) return;
      setMoneyConnected(moneyConnectedFromProviders(connectors ?? []));
      setOwnedFileCount(ownedFileCountFromLibrary(library.data ?? []));
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [nonprofitId]);

  return { moneyConnected, ownedFileCount, loading };
}
