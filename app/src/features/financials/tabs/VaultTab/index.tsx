import React, { useCallback, useState } from 'react';
import { Modal } from '@components/ui/Modal';
import ApiKeyConnect from '../../integrations/ApiKeyConnect';
import LGLConnect from '../../integrations/LGLConnect';
import { API_KEY_PROVIDER_KEYS } from '../../integrations/apiKeyProviders';
import { ConnectorVaultPanel } from '../../integrations/connect-host/ConnectorVaultPanel';

export type VaultTabProps = {
  nonprofitId?: string | null;
  canManage?: boolean;
};

/**
 * Standalone Settings > Vault panel.
 *
 * Separates Credential Vault inspection, live connection checks, What Phil Sees,
 * key rotation, and disconnect controls out of Settings > Integrations so each
 * surface carries one clear job.
 */
const VaultTab = ({ nonprofitId, canManage = false }: VaultTabProps) => {
  const [showLgl, setShowLgl] = useState(false);
  const [apiKeyProvider, setApiKeyProvider] = useState<string | null>(null);
  const [refreshSeq, setRefreshSeq] = useState(0);

  const bumpRefresh = useCallback(() => {
    setRefreshSeq((prev) => prev + 1);
  }, []);

  const handleRotateKey = useCallback((provider: string) => {
    if (provider === 'littlegreenlight') {
      setShowLgl(true);
      return;
    }
    if (API_KEY_PROVIDER_KEYS.includes(provider)) {
      setApiKeyProvider(provider);
    }
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <Modal
        isOpen={showLgl}
        onClose={() => setShowLgl(false)}
        size="md"
        aria-label="Rotate Little Green Light credential"
      >
        {showLgl ? (
          <LGLConnect
            nonprofitId={nonprofitId}
            onConnectionChange={() => {
              bumpRefresh();
            }}
          />
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(apiKeyProvider)}
        onClose={() => setApiKeyProvider(null)}
        size="md"
        aria-label="Rotate connector credential"
      >
        {apiKeyProvider ? (
          <ApiKeyConnect
            provider={apiKeyProvider}
            nonprofitId={nonprofitId}
            onConnected={() => {
              setApiKeyProvider(null);
              bumpRefresh();
            }}
            onCancel={() => setApiKeyProvider(null)}
          />
        ) : null}
      </Modal>

      <ConnectorVaultPanel
        key={refreshSeq}
        nonprofitId={nonprofitId}
        isAdmin={canManage}
        onRotateKey={handleRotateKey}
      />
    </div>
  );
};

export default VaultTab;
