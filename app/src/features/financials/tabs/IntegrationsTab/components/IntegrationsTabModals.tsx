/* eslint-disable no-restricted-syntax -- Modal code splitting keeps PlaidWorkflowsModal and UniversalToolBridgeModal (papaparse) out of the financials.js entry chunk. */
import React from 'react';
import PlaidLink from '../../../integrations/PlaidLink';
import { Modal } from '@components/ui/Modal';
import type { ConnectorSpec } from '@config/integrations/catalog';
import LGLConnect from '../../../integrations/LGLConnect';
import ApiKeyConnect from '../../../integrations/ApiKeyConnect';

const PlaidWorkflowsModal = React.lazy(() =>
  import('./PlaidWorkflowsModal').then((m) => ({ default: m.PlaidWorkflowsModal })),
);
const UniversalToolBridgeModal = React.lazy(() =>
  import('./UniversalToolBridgeModal').then((m) => ({
    default: m.UniversalToolBridgeModal,
  })),
);

export type IntegrationsTabModalsProps = {
  nonprofitId?: string | null;
  showPlaid: boolean;
  setShowPlaid: (open: boolean) => void;
  showLgl: boolean;
  setShowLgl: (open: boolean) => void;
  showWorkflows: boolean;
  setShowWorkflows: (open: boolean) => void;
  plaidConnected: boolean;
  apiKeyProvider: string | null;
  setApiKeyProvider: (next: string | null) => void;
  bridgeOpen: boolean;
  setBridgeOpen: (open: boolean) => void;
  bridgeSpec: ConnectorSpec | null;
  confirmConnection?: (providerKey: string, syncPayload?: unknown) => Promise<unknown>;
  fetchStatuses: () => Promise<void> | void;
};

export function IntegrationsTabModals({
  nonprofitId,
  showPlaid,
  setShowPlaid,
  showLgl,
  setShowLgl,
  showWorkflows,
  setShowWorkflows,
  plaidConnected,
  apiKeyProvider,
  setApiKeyProvider,
  bridgeOpen,
  setBridgeOpen,
  bridgeSpec,
  confirmConnection,
  fetchStatuses,
}: IntegrationsTabModalsProps) {
  return (
    <>
      <Modal
        isOpen={showPlaid}
        onClose={() => setShowPlaid(false)}
        size="md"
        aria-label="Connect bank via Plaid"
      >
        {showPlaid && (
          <PlaidLink
            nonprofitId={nonprofitId}
            onSuccess={(data?: unknown) => {
              setShowPlaid(false);
              void confirmConnection?.('plaid', data);
              void fetchStatuses();
            }}
            onClose={() => setShowPlaid(false)}
          />
        )}
      </Modal>

      <Modal
        isOpen={showLgl}
        onClose={() => setShowLgl(false)}
        size="md"
        aria-label="Connect Little Green Light"
      >
        {showLgl && <LGLConnect nonprofitId={nonprofitId} onConnectionChange={fetchStatuses} />}
      </Modal>

      {showWorkflows && (
        <React.Suspense fallback={null}>
          <PlaidWorkflowsModal
            open={showWorkflows}
            onClose={() => setShowWorkflows(false)}
            nonprofitId={nonprofitId}
            plaidConnected={plaidConnected}
          />
        </React.Suspense>
      )}

      <Modal
        isOpen={!!apiKeyProvider}
        onClose={() => setApiKeyProvider(null)}
        size="md"
        aria-label="Connect a donor system"
      >
        {apiKeyProvider && (
          <ApiKeyConnect
            provider={apiKeyProvider}
            nonprofitId={nonprofitId}
            onConnected={(summary?: unknown) => {
              const connectedKey = apiKeyProvider;
              setApiKeyProvider(null);
              void confirmConnection?.(connectedKey, summary);
              void fetchStatuses();
            }}
            onCancel={() => setApiKeyProvider(null)}
          />
        )}
      </Modal>

      <Modal
        isOpen={bridgeOpen}
        onClose={() => setBridgeOpen(false)}
        size="lg"
        aria-label="Universal tool and data bridge"
      >
        {bridgeOpen && (
          <React.Suspense fallback={null}>
            <UniversalToolBridgeModal
              nonprofitId={nonprofitId}
              initialSpec={bridgeSpec}
              onComplete={() => {
                if (bridgeSpec) void confirmConnection?.(bridgeSpec.key);
                void fetchStatuses();
              }}
              onClose={() => setBridgeOpen(false)}
            />
          </React.Suspense>
        )}
      </Modal>
    </>
  );
}
