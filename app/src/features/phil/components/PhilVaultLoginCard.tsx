import React, { useState } from 'react';
import { FileSpreadsheet, Lock, Monitor, Users } from 'lucide-react';
import { ConnectorMark } from '@components/ui/ConnectorMark';
import type { ConnectorSpec } from '@config/integrations/catalog';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  dispatchDashboardTabNavigation,
  dispatchIntegrationConnectLaunch,
  resolveIntegrationLauncherKey,
} from '../runtime/philUiActionBus';
import { PhilConnectorPortingCard, type ConnectorPortingStage } from './philConnectorPortingCard';
import { resolveVaultConnectPresentation } from './philConnectorSchemaView';
import { PhilConnectorCard, resolveConnectorCardSpec } from './PhilConnectorCard';
import { PhilConnectorStackCard } from './PhilConnectorStackCard';
import { PhilVaultLoginModal } from './PhilVaultLoginModal';
import pStencil from './philConnectorPortingStencil.module.css';
import stencil from './philConnectorStencil.module.css';

export { PhilVaultLoginModal } from './PhilVaultLoginModal';
export {
  PHIL_LAUNCH_VAULT_LOGIN_EVENT,
  parseStagedVaultLogin,
  type PhilLaunchVaultLoginDetail,
  type StagedVaultLoginAction,
} from '../runtime/stagedCommitAction';
import type { StagedConnectorCustody, StagedVaultLoginAction } from '../runtime/stagedCommitAction';

const EXTRA_HOST_SLUGS = new Set(['monday', 'google', 'airtable', 'mailchimp']);
export const S_VAULT_CARD: React.CSSProperties = {
  background: 'var(--ml-elev-3, var(--ml-color-surface-card))',
  borderColor: 'var(--ml-color-border-subtle)',
  color: 'var(--ml-color-text-primary)',
};

export function resolveVaultConnectorSpec(slug: string, name: string): ConnectorSpec {
  return resolveConnectorCardSpec(slug, name);
}

export function tryLaunchConnectorHost(
  slug: string,
  label: string,
  custody?: StagedConnectorCustody,
): boolean {
  const key = resolveIntegrationLauncherKey(slug);
  if (key && !custody) return dispatchIntegrationConnectLaunch(slug, label);
  if (!key && !EXTRA_HOST_SLUGS.has(slug)) return false;
  const detail = { provider: key ?? slug, label, ...(custody ? { custody } : {}), handled: false };
  window.dispatchEvent(new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, { detail }));
  return detail.handled === true;
}

function VaultCardInner(p: {
  action: StagedVaultLoginAction;
  nonprofitId: string | null | undefined;
  allowApprove: boolean;
}) {
  const { action, nonprofitId, allowApprove } = p;
  const [stage, setStage] = useState<ConnectorPortingStage>('connect');
  const [saved, setSaved] = useState(false);
  const [delegate, setDelegate] = useState(false);
  const [modal, setModal] = useState<'login' | 'computer' | null>(null);
  const [tick, setTick] = useState(0);
  const meta = resolveVaultConnectPresentation(action, saved);
  const spec = resolveVaultConnectorSpec(meta.slug, action.providerName);
  const sub =
    saved && stage === 'connect'
      ? `Saved to Phil's vault for ${action.domain}`
      : action.syncSummary;
  const target = {
    slug: meta.slug,
    rawKey: action.providerKey.trim().toLowerCase(),
    providerName: action.providerName,
    destLabel: meta.destLabel,
    destTab: meta.destTab,
    ...(action.custody ? { custody: action.custody } : {}),
  };
  const headText =
    meta.auth === 'portal' ? `Sign in to ${action.providerName}` : `Connect ${action.providerName}`;
  const bump = () => setTick((n) => n + 1);
  const onPri = () => {
    if (!tryLaunchConnectorHost(meta.slug, action.providerName, action.custody)) setModal('login');
  };

  return (
    <>
      <div
        data-testid={`phil-vault-login-card-${action.providerKey}`}
        className={pStencil.cardColumn}
        style={S_VAULT_CARD}
      >
        <div className={pStencil.cardTopRow}>
          <div className={stencil.cardLeft}>
            <ConnectorMark spec={spec} size={36} />
            <div className={stencil.cardMeta}>
              <div className={stencil.titleRow}>
                <span className={stencil.title}>{headText}</span>
                <span className={stencil.pill}>{meta.badge}</span>
                {action.custody ? (
                  <span
                    data-testid={`phil-vault-custody-${action.providerKey}`}
                    className={stencil.pill}
                  >
                    {action.custody === 'mirrored' ? 'Live Mirror' : 'Port & Adopt'}
                  </span>
                ) : null}
              </div>
              {sub ? <div className={stencil.subtitle}>{sub}</div> : null}
            </div>
          </div>
          {stage === 'connect' ? (
            <div className={stencil.cardActions}>
              <button
                type="button"
                disabled={!allowApprove}
                onClick={() => setModal('computer')}
                className={stencil.secondaryBtn}
              >
                <Monitor size={13} /> Computer
              </button>
              <button
                type="button"
                disabled={!allowApprove}
                onClick={onPri}
                className={stencil.primaryBtn}
              >
                <Lock size={13} /> {meta.cta}
              </button>
            </div>
          ) : null}
        </div>
        {stage === 'connect' ? (
          <div className={pStencil.cardSubFooter}>
            <div className={pStencil.linkGroup}>
              <button
                type="button"
                onClick={() => setDelegate((v) => !v)}
                className={pStencil.linkBtn}
              >
                <Users size={12} /> Someone else holds this login
              </button>
              <button
                type="button"
                onClick={() => dispatchDashboardTabNavigation(meta.destTab)}
                className={pStencil.linkBtn}
              >
                <FileSpreadsheet size={12} /> Drop CSV instead
              </button>
            </div>
            {saved ? (
              <button
                type="button"
                disabled={!allowApprove}
                onClick={bump}
                className={pStencil.goldLinkBtn}
              >
                Review schema &amp; port
              </button>
            ) : null}
            {delegate ? (
              <div className={pStencil.delegateBox}>
                <span>
                  Invite the teammate who manages {action.providerName} so they can authorize in
                  their own browser.
                </span>
                <button
                  type="button"
                  onClick={() => dispatchDashboardTabNavigation('team')}
                  className={pStencil.goldLinkBtn}
                  style={{ flexShrink: 0 }}
                >
                  Open Team
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <PhilConnectorPortingCard
          target={target}
          nonprofitId={nonprofitId}
          allowApprove={allowApprove}
          connectTick={tick}
          stage={stage}
          onStageChange={setStage}
          onSaved={() => setSaved(true)}
        />
      </div>
      {modal !== null ? (
        <PhilVaultLoginModal
          isOpen={true}
          onClose={() => setModal(null)}
          nonprofitId={nonprofitId}
          action={action}
          initialView={modal}
          onConnected={bump}
        />
      ) : null}
    </>
  );
}

export function PhilVaultLoginCard(p: {
  action: StagedVaultLoginAction;
  nonprofitId: string | null | undefined;
  allowApprove?: boolean;
}): React.ReactElement {
  const allow = p.allowApprove ?? true;
  if (p.action.stackItems && p.action.stackItems.length >= 2) {
    return (
      <PhilConnectorStackCard
        items={p.action.stackItems}
        nonprofitId={p.nonprofitId}
        allowApprove={allow}
        syncSummary={p.action.syncSummary}
      />
    );
  }
  if (p.action.authMode) {
    return (
      <PhilConnectorCard
        providerKey={p.action.providerKey}
        providerName={p.action.providerName}
        domain={p.action.domain}
        authMode={p.action.authMode}
        authKind={p.action.authKind}
        nonprofitId={p.nonprofitId}
        custody={p.action.custody}
        allowApprove={allow}
      />
    );
  }
  return (
    <VaultCardInner
      key={p.action.providerKey}
      action={p.action}
      nonprofitId={p.nonprofitId}
      allowApprove={allow}
    />
  );
}
