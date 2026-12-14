/**
 * The connector half of the importer: is a CRM connected, and run a sync.
 *
 * Lifted out of DonorImporter unchanged when the CSV review step pushed that
 * file over the modularity target. It is a clean seam because the two halves of
 * the modal share nothing but the error banner: a CRM sync is a server-side
 * pull, a CSV import is a client-side parse and push.
 */

import { useEffect, useState } from 'react';
import { integrationsApi } from '@api';

interface UseCrmSyncArgs {
  isOpen: boolean;
  nonprofitId: string | undefined;
  onSynced?: () => void;
  onError: (message: string) => void;
}

export function useCrmSync({ isOpen, nonprofitId, onSynced, onError }: UseCrmSyncArgs) {
  /** null while the connection check is in flight. */
  const [sfConnected, setSfConnected] = useState<boolean | null>(null);
  const [syncing, setSyncing] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the orchestrator's sync envelope is untyped at the @api boundary
  const [syncResult, setSyncResult] = useState<any>(null);

  useEffect(() => {
    if (!isOpen || !nonprofitId) return;
    setSfConnected(null);
    integrationsApi
      .getSalesforceConnection(nonprofitId)
      .then((res) => setSfConnected((res.data?.length || 0) > 0))
      .catch(() => setSfConnected(false));
  }, [isOpen, nonprofitId]);

  const runSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const { data, error } = await integrationsApi.salesforceSync({
        nonprofitId,
        fullSync: false,
      });
      if (error) throw error;
      setSyncResult(data);
      if (onSynced) onSynced();
    } catch (e) {
      onError((e as Error).message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  return { sfConnected, syncing, syncResult, runSync };
}
