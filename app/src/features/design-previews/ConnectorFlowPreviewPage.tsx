import React, { useEffect, useState } from 'react';
import { Moon, Sparkles, Sun } from 'lucide-react';
import { PhilConnectHost, VaultTab } from '@features/financials';
import { PhilConnectorStreamArrivalMount, PhilStateProvider } from '@features/phil';
import { typography } from '@styles/tokens';
import { PREVIEW_NONPROFIT_ID } from './connectorFlowPreviewFixtures';
import { installConnectorFlowPreviewShim } from './connectorFlowPreviewShim';
import { PhilStreamConnectorPreviewBody } from './PhilStreamConnectorPreviewBody';

type Scene = 'morning' | 'evening';
type DoorTab = 'phil' | 'drawer' | 'vault';

const TABS: ReadonlyArray<{ id: DoorTab; label: string }> = [
  { id: 'phil', label: 'Phil Stream & Inline Connect' },
  { id: 'drawer', label: 'Connect Your Tools (All 99)' },
  { id: 'vault', label: 'Settings > Organization > Vault' },
];

function parseDoorTab(raw: string | null): DoorTab {
  if (raw === 'drawer' || raw === 'vault') return raw;
  return 'phil';
}

export default function ConnectorFlowPreviewPage() {
  const params = new URLSearchParams(window.location.search);
  const [scene, setScene] = useState<Scene>(() =>
    params.get('scene') === 'evening' ? 'evening' : 'morning',
  );
  const [activeTab, setActiveTab] = useState<DoorTab>(() => parseDoorTab(params.get('door')));

  useEffect(() => {
    const cleanup = installConnectorFlowPreviewShim(new Set(['quickbooks', 'bloomerang']));
    return cleanup;
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', scene);
    return () => {
      if (prev === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', prev);
    };
  }, [scene]);

  useEffect(() => {
    if (activeTab === 'drawer') {
      window.dispatchEvent(new CustomEvent('ml-open-connect-tools-modal'));
    }
  }, [activeTab]);

  return (
    <PhilStateProvider>
      <PhilConnectorStreamArrivalMount />
      <PhilConnectHost nonprofitId={PREVIEW_NONPROFIT_ID} />
      <div data-ml-scene={scene}>
        <main
          data-scene-native="true"
          data-testid="connector-flow-preview"
          style={{
            minHeight: '100vh',
            padding: '2rem 2.25rem 3rem',
            background: 'var(--td-sky, var(--ml-color-bg-app))',
            color: 'var(--ml-color-text-primary)',
            fontFamily: typography.family,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '2rem',
          }}
        >
          <div
            style={{
              maxWidth: '68rem',
              width: '100%',
              margin: '0 auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.35rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
              }}
            >
              <div>
                <h1
                  style={{
                    margin: 0,
                    fontFamily: typography.serif,
                    fontSize: typography['3xl'],
                    fontWeight: typography.semibold,
                  }}
                >
                  Connected data &amp; Phil
                </h1>
                <p
                  data-sample="true"
                  style={{
                    margin: '0.3rem 0 0',
                    fontSize: typography.sm,
                    color: 'var(--ml-color-text-muted)',
                  }}
                >
                  Sample workspace for Monterey Youth Alliance: a live preview built from fixtures,
                  not an organization&apos;s data.
                </p>
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  padding: '0.25rem',
                  borderRadius: '999px',
                  border: '1px solid var(--ml-color-border-subtle)',
                  background: 'var(--ml-elev-2, var(--ml-color-surface-card))',
                }}
              >
                {(['morning', 'evening'] as const).map((arm) => {
                  const on = scene === arm;
                  return (
                    <button
                      key={arm}
                      type="button"
                      aria-label={`Switch to ${arm} scene`}
                      onClick={() => setScene(arm)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 32,
                        height: 28,
                        borderRadius: '999px',
                        border: 'none',
                        cursor: 'pointer',
                        background: on ? 'var(--ml-color-accent-gold, #8c6d23)' : 'transparent',
                        color: on ? '#ffffff' : 'var(--ml-color-text-muted)',
                      }}
                    >
                      {arm === 'morning' ? <Sun size={14} /> : <Moon size={14} />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Connector entry doors"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.35rem',
                padding: '0.35rem',
                borderRadius: '16px',
                background: 'var(--ml-elev-2, var(--ml-color-surface-card))',
                border: '1px solid var(--ml-color-border-subtle)',
              }}
            >
              {TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`door-tab-${t.id}`}
                    onClick={() => {
                      setActiveTab(t.id);
                      if (t.id === 'drawer') {
                        window.dispatchEvent(new CustomEvent('ml-open-connect-tools-modal'));
                      }
                    }}
                    style={{
                      flex: '1 1 auto',
                      padding: '0.55rem 1rem',
                      borderRadius: '12px',
                      border: active
                        ? '1px solid var(--ml-color-border-subtle)'
                        : '1px solid transparent',
                      background: active ? 'var(--ml-elev-3, #ffffff)' : 'transparent',
                      color: active ? 'var(--ml-color-text-primary)' : 'var(--ml-color-text-muted)',
                      fontSize: '0.84rem',
                      fontWeight: active ? 700 : 500,
                      cursor: 'pointer',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {activeTab === 'phil' || activeTab === 'drawer' ? (
              <PhilStreamConnectorPreviewBody />
            ) : null}
            {activeTab === 'vault' ? (
              <VaultTab nonprofitId={PREVIEW_NONPROFIT_ID} canManage />
            ) : null}
          </div>

          <div
            style={{
              position: 'sticky',
              bottom: '1.15rem',
              display: 'flex',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.55rem',
                padding: '0.5rem 1rem 0.5rem 0.65rem',
                borderRadius: '999px',
                background: 'var(--ml-elev-3, #ffffff)',
                border: '1px solid var(--ml-color-border-subtle)',
                boxShadow: '0 10px 28px rgba(20, 18, 12, 0.12)',
                fontSize: '0.84rem',
                fontWeight: 600,
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '999px',
                  background: 'radial-gradient(circle at 35% 30%, #f6df9e, #a8822b 72%)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Sparkles size={11} color="#ffffff" />
              </span>
              <span>Phil</span>
            </div>
          </div>
        </main>
      </div>
    </PhilStateProvider>
  );
}
