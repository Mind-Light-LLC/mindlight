import React from 'react';
import type { ConnectorCustodyMode } from '@api/domains/integrations';
import { GlassSheet } from '@components/ui/glass';
import { useAuth } from '@contexts/AuthContext';
import { ConnectStackPlanBanner } from './ConnectStackPlanBanner';
import { ConnectToolCard } from './ConnectToolCard';
import {
  ConnectToolsFilterBar,
  ConnectToolsFooter,
  ConnectToolsHeader,
} from './ConnectToolsFilterBar';
import {
  resolveFooterSummary,
  resolveToolPhase,
  type ConnectToolsPrincipalKind,
} from './connectToolsV8Data';
import { ConnectorVaultPanel } from './ConnectorVaultPanel';
import { launchDirectConnect, useConnectToolsDrawerState } from './useConnectToolsDrawerState';
import { resolveLauncherDefaultCustody, type StackPlanItem } from './useConnectLauncher';
import styles from './connectToolsDrawer.module.css';

export {
  CONNECTED_TOOLS_STORAGE_KEY,
  CONNECTED_TOOLS_UPDATED_EVENT,
  OPEN_CONNECT_TOOLS_MODAL_EVENT,
  type ConnectToolsPrincipalKind,
  type ConnectedToolsUpdatedDetail,
} from './connectToolsV8Data';

export interface ConnectYourToolsModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  nonprofitId?: string | null;
  principalKind?: ConnectToolsPrincipalKind | null;
  isAdmin?: boolean;
  syncDelayMs?: number;
  initialStackItems?: readonly StackPlanItem[];
  onLaunchRealConnect?: (providerKey: string, custody?: ConnectorCustodyMode) => void;
}

const DRAWER_SHEET_STYLE: React.CSSProperties = { borderRadius: '18px' };

export const ConnectYourToolsModal: React.FC<ConnectYourToolsModalProps> = ({
  isOpen,
  onClose,
  nonprofitId,
  principalKind,
  isAdmin,
  initialStackItems,
  onLaunchRealConnect,
}) => {
  const auth = useAuth();
  const authAdmin = auth.authProviderActive ? Boolean(auth.isAdmin || auth.isNonprofitAdmin) : true;
  const effectiveIsAdmin = isAdmin !== undefined ? isAdmin : authAdmin;
  const st = useConnectToolsDrawerState({
    isOpen,
    onClose,
    nonprofitId,
    principalKind,
    initialStackItems,
    onLaunchRealConnect,
  });

  if (!st.effectiveOpen) return null;
  const { hasAnyConnected, footerText } = resolveFooterSummary(st.connectedSet);
  const inVault = st.ui.view === 'vault';

  return (
    <GlassSheet
      open={st.effectiveOpen}
      onClose={st.handleClose}
      side="right"
      layer="workspaceDialog"
      aria-label="Connect your tools"
      className={styles.drawerPanel}
      style={DRAWER_SHEET_STYLE}
    >
      <div
        data-testid="connect-your-tools-modal"
        data-scene-native="true"
        data-principal-kind={st.effectivePrincipalKind ?? 'nonprofit'}
        className={styles.drawer}
      >
        <ConnectToolsHeader onClose={st.handleClose} principalKind={st.effectivePrincipalKind} />
        <input
          ref={st.csvFileInputRef}
          type="file"
          accept=".csv,text/csv"
          aria-label="Upload connector CSV export"
          data-testid="connect-tools-csv-input"
          style={{ display: 'none' }}
          onChange={(e) => void st.handleCsvFileChange(e)}
        />

        {inVault ? (
          <div className={styles.cardsViewport}>
            <ConnectorVaultPanel
              nonprofitId={nonprofitId}
              focusProvider={st.ui.vaultKey}
              isAdmin={effectiveIsAdmin}
              onBack={() => st.patchUi({ view: 'tools' })}
              onRotateKey={(k) => {
                st.handleClose();
                launchDirectConnect(k, st.custodyByKey[k], onLaunchRealConnect);
              }}
              onChanged={() => void st.refreshReadiness()}
            />
          </div>
        ) : null}

        {st.stackPlan.length > 0 && !inVault ? (
          <ConnectStackPlanBanner
            items={st.stackPlan}
            showAllTools={!st.inStackView}
            onToggleShowAll={() => {
              st.patchUi({ query: '' });
              st.setShowAll((v) => !v);
            }}
            custodyByKey={st.custodyByKey}
          />
        ) : null}

        <ConnectToolsFilterBar
          query={st.ui.query}
          onQueryChange={(query) => st.patchUi({ query })}
          activeFilter={st.ui.filter}
          onFilterChange={(filter) => {
            st.setShowAll(true);
            st.patchUi({ filter });
          }}
          hidden={inVault}
        />

        <div
          className={styles.cardsViewport}
          hidden={inVault}
          style={inVault ? { display: 'none' } : undefined}
        >
          {st.ui.err ? (
            <div role="alert" data-testid="connect-tools-error" className={styles.emptyState}>
              {st.ui.err}
            </div>
          ) : null}
          {st.visibleConnectors.length === 0 ? (
            <div data-testid="connect-tools-empty" className={styles.emptyState}>
              No matching integrations found for &ldquo;{st.ui.query}&rdquo;.
            </div>
          ) : (
            <div data-testid="connect-tools-grid" className={styles.stack}>
              {st.visibleConnectors.map((spec) => {
                const inStack = st.stackKeySet.has(spec.key);
                const custody = inStack
                  ? (st.custodyByKey[spec.key] ?? resolveLauncherDefaultCustody(spec.key))
                  : null;
                return (
                  <ConnectToolCard
                    key={spec.key}
                    spec={spec}
                    phase={resolveToolPhase(
                      !!st.syncingKeys[spec.key],
                      st.readinessByKey[spec.key],
                    )}
                    readiness={st.readinessByKey[spec.key] ?? null}
                    custody={custody}
                    onToggleCustody={inStack ? st.handleToggleCustody : undefined}
                    onUploadCsv={
                      nonprofitId?.trim()
                        ? (s) => {
                            st.csvTargetSpecRef.current = s;
                            st.csvFileInputRef.current?.click();
                          }
                        : undefined
                    }
                    onConnect={st.handlePrimaryConnect}
                    onSyncNow={nonprofitId?.trim() ? st.handleSyncNow : undefined}
                    onPortalSignIn={st.handlePortalSignIn}
                    onOpenVault={(vaultKey) => st.patchUi({ view: 'vault', vaultKey })}
                    reason={
                      st.ui.filter === 'recommended' && st.ui.query.trim().length === 0
                        ? st.reasons.get(spec.key)
                        : undefined
                    }
                  />
                );
              })}
            </div>
          )}
        </div>

        <ConnectToolsFooter
          hasAnyConnected={hasAnyConnected}
          footerText={footerText}
          activeView={st.ui.view}
          onToggleVault={() =>
            inVault ? st.patchUi({ view: 'tools' }) : st.patchUi({ view: 'vault', vaultKey: null })
          }
          onDone={st.handleClose}
        />
      </div>
    </GlassSheet>
  );
};

export default ConnectYourToolsModal;
