import React, { useCallback, useEffect, useState } from 'react';
import {
  PHIL_CONNECT_CONFIRMED_EVENT,
  PhilChatMessages,
  PhilConnectorCard,
  dispatchIntegrationConnectLaunch,
  usePhilMessages,
  usePhilMessagesSetter,
  type ConnectorCardStatusState,
} from '@features/phil';
import {
  ASK_PHIL_CITED_ANSWER_MESSAGE,
  ASK_PHIL_QUESTION_MESSAGE,
  INITIAL_PREVIEW_MESSAGES,
  PREVIEW_NONPROFIT_ID,
  SAMPLE_KEELA_CSV,
  SWEEP_DELTA_PREVIEW_MESSAGE,
} from './connectorFlowPreviewFixtures';

const noop = () => {};

const CHIP_STYLE: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-elev-2, var(--ml-color-surface-card))',
  color: 'var(--ml-color-text-primary)',
  fontSize: '0.8rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export function PhilStreamConnectorPreviewBody() {
  const messages = usePhilMessages();
  const setMessages = usePhilMessagesSetter();
  const [seeded, setSeeded] = useState(false);
  const [custodyMap, setCustodyMap] = useState<Record<string, 'mirrored' | 'adopted'>>({
    quickbooks: 'mirrored',
    plaid: 'mirrored',
    bloomerang: 'adopted',
    keela: 'adopted',
    signupgenius: 'adopted',
  });
  const [cardStatus, setCardStatus] = useState<Record<string, ConnectorCardStatusState>>({
    quickbooks: 'reconciled',
  });

  useEffect(() => {
    if (!seeded && messages.length === 0) {
      setMessages(INITIAL_PREVIEW_MESSAGES);
      setSeeded(true);
    }
  }, [messages.length, seeded, setMessages]);

  useEffect(() => {
    const onConfirmed = (e: Event) => {
      const d = (e as CustomEvent<{ provider?: string; status?: string }>).detail;
      if (d?.provider && d.status === 'synced') {
        setCardStatus((prev) => ({ ...prev, [d.provider!]: 'reconciled' }));
      }
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmed);
    return () => window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmed);
  }, []);

  const toggleCustody = useCallback((key: string) => {
    setCustodyMap((p) => ({ ...p, [key]: p[key] === 'mirrored' ? 'adopted' : 'mirrored' }));
  }, []);

  const triggerBankArrival = useCallback(() => {
    setCardStatus((p) => ({ ...p, plaid: 'reconciled' }));
    window.dispatchEvent(
      new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, {
        detail: {
          provider: 'plaid',
          providerName: 'Plaid (Chase Operating)',
          status: 'synced',
          syncedCounts: { transactions: 196 },
          totalSynced: 196,
          syncRunId: 'run-plaid-demo-1',
          destination: {
            label: 'Finance view',
            linkText: 'Open Finance view',
            href: '/dashboard/financials',
            modeKey: 'financials',
          },
        },
      }),
    );
  }, []);

  const openKeelaSampleCsv = useCallback(() => {
    dispatchIntegrationConnectLaunch('Keela');
    requestAnimationFrame(() => {
      const input = document.querySelector(
        '[data-testid="inline-catalog-csv-input"]',
      ) as HTMLInputElement | null;
      if (!input) return;
      const file = new File([SAMPLE_KEELA_CSV], 'keela-gala-gifts.csv', { type: 'text/csv' });
      const dt = new DataTransfer();
      dt.items.add(file);
      Object.defineProperty(input, 'files', { value: dt.files, configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }, []);

  return (
    <div
      style={{
        maxWidth: '48rem',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
      }}
    >
      <PhilChatMessages
        messages={messages.slice(0, 2)}
        setMessages={setMessages}
        setInput={noop}
        streamingIdx={-1}
        setStreamingIdx={noop}
        thinkingState={{ isActive: false }}
        nonprofitId={null}
        onExecuteUiAction={noop}
        onRewindFromMessage={undefined}
        onFocusInput={noop}
        onApplyLamPlan={undefined}
        onApplyCardActions={undefined}
        onNavigateFromCard={undefined}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <PhilConnectorCard
          providerKey="quickbooks"
          providerName="QuickBooks Online"
          authMode="oauth"
          custody={custodyMap.quickbooks}
          onToggleCustody={() => toggleCustody('quickbooks')}
          statusState={cardStatus.quickbooks ?? 'needs_auth'}
          statusLabel={
            cardStatus.quickbooks === 'reconciled' ? '28 accounts · 384 txns synced' : undefined
          }
          onOAuthConnect={() => dispatchIntegrationConnectLaunch('quickbooks')}
          onStartPort={() => dispatchIntegrationConnectLaunch('quickbooks')}
          nonprofitId={PREVIEW_NONPROFIT_ID}
        />
        <PhilConnectorCard
          providerKey="plaid"
          providerName="Plaid Bank Feed"
          authMode="oauth"
          custody={custodyMap.plaid}
          onToggleCustody={() => toggleCustody('plaid')}
          statusState={cardStatus.plaid ?? 'needs_auth'}
          statusLabel={cardStatus.plaid === 'reconciled' ? '196 cleared bank items' : undefined}
          onOAuthConnect={triggerBankArrival}
          onStartPort={triggerBankArrival}
          nonprofitId={PREVIEW_NONPROFIT_ID}
        />
        <PhilConnectorCard
          providerKey="bloomerang"
          providerName="Bloomerang"
          authMode="api_key"
          custody={custodyMap.bloomerang}
          onToggleCustody={() => toggleCustody('bloomerang')}
          statusState={cardStatus.bloomerang ?? 'needs_auth'}
          statusLabel={
            cardStatus.bloomerang === 'reconciled' ? '112 donors · 245 gifts' : undefined
          }
          onOAuthConnect={() => dispatchIntegrationConnectLaunch('bloomerang')}
          nonprofitId={PREVIEW_NONPROFIT_ID}
        />
        <PhilConnectorCard
          providerKey="keela"
          providerName="Keela (Export & Drop CSV)"
          authMode="oauth"
          custody={custodyMap.keela}
          onToggleCustody={() => toggleCustody('keela')}
          statusState={cardStatus.keela ?? 'needs_auth'}
          statusLabel={
            cardStatus.keela === 'reconciled'
              ? '3 contacts · 3 gifts imported'
              : 'CSV / Sheet Intake'
          }
          onOAuthConnect={() => dispatchIntegrationConnectLaunch('keela')}
          onStartPort={() => dispatchIntegrationConnectLaunch('keela')}
          nonprofitId={PREVIEW_NONPROFIT_ID}
        />
        <PhilConnectorCard
          providerKey="signupgenius"
          providerName="SignUpGenius"
          authMode="browser_login"
          custody={custodyMap.signupgenius}
          onToggleCustody={() => toggleCustody('signupgenius')}
          statusState={cardStatus.signupgenius ?? 'needs_auth'}
          nonprofitId={PREVIEW_NONPROFIT_ID}
        />
      </div>

      {messages.length > 2 ? (
        <PhilChatMessages
          messages={messages.slice(2)}
          setMessages={setMessages}
          setInput={noop}
          streamingIdx={-1}
          setStreamingIdx={noop}
          thinkingState={{ isActive: false }}
          nonprofitId={null}
          onExecuteUiAction={noop}
          onRewindFromMessage={undefined}
          onFocusInput={noop}
          onApplyLamPlan={undefined}
          onApplyCardActions={undefined}
          onNavigateFromCard={undefined}
        />
      ) : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.5rem' }}>
        <button
          type="button"
          data-testid="preview-load-keela-csv"
          onClick={openKeelaSampleCsv}
          style={CHIP_STYLE}
        >
          1. Preview &amp; confirm Keela CSV intake
        </button>
        <button
          type="button"
          data-testid="preview-trigger-sweep"
          onClick={() => setMessages((prev) => [...prev, SWEEP_DELTA_PREVIEW_MESSAGE])}
          style={CHIP_STYLE}
        >
          2. When upstream data changes (15m sweep)
        </button>
        <button
          type="button"
          data-testid="preview-ask-phil"
          onClick={() =>
            setMessages((prev) => [
              ...prev,
              ASK_PHIL_QUESTION_MESSAGE,
              ASK_PHIL_CITED_ANSWER_MESSAGE,
            ])
          }
          style={CHIP_STYLE}
        >
          3. Ask Phil across connected tools
        </button>
      </div>
    </div>
  );
}
