import React from 'react';
import { AlertCircle, Check } from 'lucide-react';
import type { ConnectorCustodyMode, ConnectorReadinessEntry } from '@api/domains/integrations';
import { ConnectorMark } from '@components/ui/ConnectorMark';
import type { ConnectorSpec } from '@config/integrations/catalog';
import { connectorLogo } from '@config/integrations/logos';
import {
  buildRealSyncedMetrics,
  computePortingProgress,
  resolveConnectToolView,
  resolvePortalDomain,
  resolveToolActionRoute,
  type ToolConnectionPhase,
} from './connectToolsV8Data';
import { ConnectToolCardDetails } from './ConnectToolCardDetails';
import styles from './connectToolsDrawer.module.css';
import vaultStyles from './connectorVault.module.css';
import { resolveOperationalBadge } from './connectorVaultModel';

export interface ConnectToolCardProps {
  spec: ConnectorSpec;
  phase?: ToolConnectionPhase;
  readiness?: ConnectorReadinessEntry | null;
  custody?: ConnectorCustodyMode | null;
  onToggleCustody?: (key: string, next: ConnectorCustodyMode) => void;
  onUploadCsv?: (spec: ConnectorSpec) => void;
  onConnect: (key: string) => void;
  onSyncNow?: (key: string) => void;
  onPortalSignIn?: (spec: ConnectorSpec, domain: string) => void;
  onOpenVault?: (key: string) => void;
  reason?: string;
}

export const ConnectToolCard: React.FC<ConnectToolCardProps> = (props) => {
  const { spec, phase = 'idle', readiness = null, custody = null } = props;
  const { onToggleCustody, onUploadCsv, onConnect, onSyncNow, onPortalSignIn, onOpenVault } = props;
  const reason = props.reason?.trim() ?? '';
  const view = resolveConnectToolView(spec);
  const opBadge = resolveOperationalBadge(readiness);
  const hasRealLogo = connectorLogo(spec.key) !== null;
  const needsReconnect =
    phase === 'reauth_required' ||
    Boolean(readiness?.reauthRequired || readiness?.status === 'error');
  const isBusy =
    !needsReconnect &&
    (phase === 'syncing' ||
      readiness?.status === 'syncing' ||
      readiness?.syncRunStatus === 'running');
  const isConnected =
    !needsReconnect && !isBusy && (phase === 'connected' || Boolean(readiness?.connected));
  const [route, portalDomain] = [
    resolveToolActionRoute(spec, readiness),
    resolvePortalDomain(spec),
  ];
  const [realMetrics, porting] = [
    buildRealSyncedMetrics(readiness?.syncedCounts),
    computePortingProgress(readiness),
  ];
  const effectiveCustody = custody ?? readiness?.custody ?? null;
  const custodyLabel = effectiveCustody === 'mirrored' ? 'Live Mirror' : 'Port & Adopt';
  const cardVars = { '--tool-brand': view.brandColor } as React.CSSProperties;
  const primaryLabel = needsReconnect
    ? 'Reconnect'
    : route === 'phil_intake'
      ? 'Connect with Phil'
      : 'Connect';
  const showsVendorSite =
    !isConnected && !isBusy && !needsReconnect && route === 'phil_intake' && Boolean(portalDomain);
  const note = needsReconnect
    ? readiness?.errorMessage ||
      'Authorization expired or failed. Reconnect to resume read-only sync.'
    : readiness?.operationalMode === 'blocked'
      ? `${view.readOnlyNote} Live OAuth is not configured yet; Phil can import an export or sign in through Vault.`
      : view.readOnlyNote;
  const vendorNote = showsVendorSite ? ' Opening the vendor site does not connect Phil.' : '';
  const portingCountLine =
    porting.totalSource > 0
      ? `${porting.totalSynced} / ${porting.totalSource} records`
      : `${porting.totalSynced} records synced so far`;
  const sliceSuffix =
    porting.sliceIndex !== null
      ? ` · 20s slice #${porting.sliceIndex}${porting.estimatedSlices ? ` of ${porting.estimatedSlices}` : ''}`
      : '';

  const pill = (tid: string, aria: string, fn: () => void, txt: string) => (
    <button
      type="button"
      data-testid={tid}
      aria-label={aria}
      onClick={fn}
      className={styles.pillBtn}
    >
      {txt}
    </button>
  );

  return (
    <div
      data-testid={`connect-tool-card-${spec.key}`}
      data-connected={isConnected ? 'true' : 'false'}
      data-busy={isBusy ? 'true' : 'false'}
      data-error={needsReconnect ? 'true' : 'false'}
      className={styles.card}
      style={cardVars}
    >
      <div className={styles.rowBetween}>
        <div className={styles.cardIdentity}>
          <div
            data-testid={`connect-tool-badge-${spec.key}`}
            data-has-logo={hasRealLogo ? 'true' : 'false'}
            data-contrast-audit="skip"
            aria-hidden="true"
            className={hasRealLogo ? styles.logoPlate : styles.brandMark}
          >
            {hasRealLogo ? <ConnectorMark spec={spec} size={34} plate={true} /> : view.badgeAbbr}
          </div>
          <div>
            <div className={styles.cardTitleLine}>
              <span className={styles.toolName}>{view.displayName}</span>
              <span className={styles.toolSubtitle} aria-hidden="true">
                {'·'}
              </span>
              <span className={styles.toolSubtitle}>{view.subtitle}</span>
            </div>
            <div className={vaultStyles.badgeMetaRow}>
              <span
                data-testid={`connect-tool-destination-${spec.key}`}
                data-synced={isConnected ? 'true' : 'false'}
                className={styles.destBadge}
              >
                {isConnected ? (
                  <>
                    <Check size={11} strokeWidth={3} aria-hidden="true" />
                    {`Added to ${view.destination}`}
                  </>
                ) : (
                  `To ${view.destination}`
                )}
              </span>
              {opBadge ? (
                <span
                  data-testid={`connect-tool-operational-${spec.key}`}
                  data-state={opBadge.state}
                  title={opBadge.detail}
                  className={vaultStyles.opBadge}
                >
                  <span aria-hidden="true">{opBadge.symbol}</span> {opBadge.label}
                </span>
              ) : null}
              {effectiveCustody && onToggleCustody && !isBusy ? (
                <button
                  type="button"
                  data-testid={`connect-tool-custody-${spec.key}`}
                  data-custody={effectiveCustody}
                  aria-label={`Switch ${view.displayName} custody mode`}
                  onClick={() =>
                    onToggleCustody(
                      spec.key,
                      effectiveCustody === 'mirrored' ? 'adopted' : 'mirrored',
                    )
                  }
                  className={styles.pillBtn}
                >
                  {custodyLabel}
                </button>
              ) : effectiveCustody ? (
                <span
                  data-testid={`connect-tool-custody-${spec.key}`}
                  data-custody={effectiveCustody}
                  className={styles.destBadge}
                >
                  {custodyLabel}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className={styles.actionsRow}>
          {!isConnected && !isBusy && spec.connect === 'import' && onUploadCsv
            ? pill(
                `connect-tool-csv-btn-${spec.key}`,
                `Upload CSV for ${view.displayName}`,
                () => onUploadCsv(spec),
                'Import CSV',
              )
            : null}
          {!isConnected &&
          !isBusy &&
          !needsReconnect &&
          route === 'phil_intake' &&
          portalDomain &&
          onPortalSignIn
            ? pill(
                `connect-tool-portal-btn-${spec.key}`,
                `Open ${view.displayName} in a new tab. This does not connect Phil.`,
                () => onPortalSignIn(spec, portalDomain),
                'Vendor site',
              )
            : null}
          {!isConnected && !isBusy && needsReconnect ? (
            <span
              data-testid={`connect-tool-status-${spec.key}`}
              data-error="true"
              className={styles.statusRow}
            >
              <AlertCircle size={14} strokeWidth={2.5} aria-hidden="true" />
              Needs reconnect
            </span>
          ) : null}
          {isConnected && onSyncNow
            ? pill(
                `connect-tool-sync-btn-${spec.key}`,
                `Sync ${view.displayName} now`,
                () => onSyncNow(spec.key),
                'Sync now',
              )
            : null}
          {(isConnected || needsReconnect) && onOpenVault
            ? pill(
                `connect-tool-vault-${spec.key}`,
                `Inspect Credential Vault for ${view.displayName}`,
                () => onOpenVault(spec.key),
                'Vault & check',
              )
            : null}

          {!isConnected && !isBusy ? (
            <button
              type="button"
              data-testid={`connect-tool-btn-${spec.key}`}
              data-pressed="false"
              aria-label={`${primaryLabel} ${view.displayName}`}
              onClick={() => onConnect(spec.key)}
              className={styles.ctaBtn}
            >
              {primaryLabel}
            </button>
          ) : isBusy ? (
            <span data-testid={`connect-tool-status-${spec.key}`} className={styles.statusRow}>
              <span className={styles.spinner} aria-hidden="true" />
              {porting.totalSource > 0 ? `Porting · Syncing ${porting.pct}%` : 'Syncing'}
            </span>
          ) : (
            <span
              data-testid={`connect-tool-status-${spec.key}`}
              data-synced="true"
              className={styles.statusRow}
            >
              <Check size={15} strokeWidth={2.75} aria-hidden="true" />
              Synced
            </span>
          )}
        </div>
      </div>

      {!isConnected && !isBusy ? (
        <p>
          {note}
          {vendorNote}
        </p>
      ) : null}
      {reason && !isConnected && !isBusy ? (
        <p data-testid={`connect-tool-reason-${spec.key}`}>{reason}</p>
      ) : null}

      <ConnectToolCardDetails
        specKey={spec.key}
        displayName={view.displayName}
        isBusy={isBusy}
        isConnected={isConnected}
        porting={porting}
        portingCountLine={portingCountLine}
        sliceSuffix={sliceSuffix}
        realMetrics={realMetrics}
        readiness={readiness}
      />
    </div>
  );
};
