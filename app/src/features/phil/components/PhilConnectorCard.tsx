import React, { useState } from 'react';
import { Check, Globe, KeyRound, Play, ShieldCheck } from 'lucide-react';
import { ConnectorMark } from '@components/ui/ConnectorMark';
import { CONNECTORS, type ConnectorSpec } from '@config/integrations/catalog';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_UI_ACTION_EVENT,
  normalizeIntegrationProviderAlias,
  resolveIntegrationLauncherKey,
} from '../runtime/philUiActionBus';
import {
  resolveVaultConnectorSlug,
  type StagedConnectorAuthMode,
  type StagedConnectorCustody,
  type StagedVaultLoginAction,
} from '../runtime/stagedVaultLogin';
import {
  resolveConnectorAccessForRole,
  type OrgConnectorGrant,
  type PhilStakeholderRole,
} from '../contracts/philDataStandard';
import { PhilConnectorApiKeyModal } from './PhilConnectorApiKeyModal';
import { PhilVaultLoginModal } from './PhilVaultLoginModal';
import stencil from './philConnectorStencil.module.css';

export type ConnectorAuthMode = StagedConnectorAuthMode;
export type ConnectorCardStatusState = 'needs_auth' | 'connected' | 'porting' | 'reconciled';

const OAUTH_SLUGS = new Set(
  'quickbooks,plaid,stripe,salesforce,hubspot,blackbaud,financialedge,google,googledrive,google_workspace,gmail,google_docs,google_sheets,outlook,onedrive,sharepoint,microsoft365,mailchimp,airtable,dropbox,boxcom'.split(
    ',',
  ),
);
const API_KEY_SLUGS = new Set(
  'givebutter,givebutter-crm,littlegreenlight,bloomerang,neoncrm,donorperfect,kindful,donorbox,zeffy,instrumentl,monday,ramp,brex,eventbrite,mailerlite,jotform,grantstation,foundation_directory,candid'.split(
    ',',
  ),
);
const SPEC_KEY_ALIASES: Readonly<Record<string, string>> = {
  givebutter: 'givebutter-crm',
  google: 'googledrive',
  google_workspace: 'googledrive',
  gmail: 'googledrive',
  google_docs: 'googledrive',
  google_sheets: 'googledrive',
  outlook: 'sharepoint',
  onedrive: 'sharepoint',
  microsoft365: 'sharepoint',
};
const EXTRA_HOST_SLUGS = new Set([
  'monday',
  'google',
  'google_workspace',
  'gmail',
  'google_docs',
  'google_sheets',
  'airtable',
  'mailchimp',
]);
const AUTH_BADGE_LABEL: Readonly<Record<ConnectorAuthMode, string>> = {
  oauth: 'OAuth 2.0',
  api_key: 'API key',
  browser_login: 'Browser login',
};
const S_STANDALONE: React.CSSProperties = {
  background: 'var(--scene-surface-card, var(--ml-elev-3))',
};

export function resolveConnectorCardSpec(slug: string, name: string): ConnectorSpec {
  const norm = resolveVaultConnectorSlug(slug);
  const aliased = SPEC_KEY_ALIASES[norm] ?? norm;
  const found = CONNECTORS.find((c) => c.key === norm || c.key === aliased);
  if (found) return name.trim() ? { ...found, name: name.trim() } : found;
  const abbr = name.replace(/\W/g, '').slice(0, 2).toUpperCase() || 'ML';
  return {
    key: norm,
    name: name.trim() || norm,
    color: 'var(--ml-color-accent-gold)',
    abbr,
  } as ConnectorSpec;
}

export function resolveConnectorAuthMode(
  providerKey: string,
  opts?: { authMode?: ConnectorAuthMode; authKind?: string },
): ConnectorAuthMode {
  if (opts?.authMode) return opts.authMode;
  if (opts?.authKind === 'oauth' || opts?.authKind === 'plaid_link') return 'oauth';
  const slug = resolveVaultConnectorSlug(providerKey);
  if (OAUTH_SLUGS.has(slug)) return 'oauth';
  if (API_KEY_SLUGS.has(slug)) return 'api_key';
  const aliased = SPEC_KEY_ALIASES[slug] ?? slug;
  const spec = CONNECTORS.find((c) => c.key === slug || c.key === aliased);
  if (spec?.connect === 'sync') {
    if (spec.auth === 'api_key') return 'api_key';
    if (spec.auth === 'oauth' || spec.auth === 'plaid_link' || spec.auth === 'stripe_connect') {
      return 'oauth';
    }
  }
  return 'browser_login';
}

function launchOAuthConnector(
  slug: string,
  label: string,
  custody?: StagedConnectorCustody,
): boolean {
  const launcherKey = resolveIntegrationLauncherKey(slug);
  const canonical = launcherKey ?? normalizeIntegrationProviderAlias(slug) ?? slug;
  const provider = launcherKey ?? (EXTRA_HOST_SLUGS.has(slug) ? slug : canonical);
  const detail = { provider, label, ...(custody ? { custody } : {}), handled: false };
  window.dispatchEvent(new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, { detail }));
  if (detail.handled === true) return true;
  window.dispatchEvent(
    new CustomEvent(PHIL_UI_ACTION_EVENT, {
      detail: {
        action: {
          type: 'open_integration_connect',
          provider: canonical,
          label: `Connect ${label}`,
          gate: { availability: 'available', reasonText: '' },
        },
      },
    }),
  );
  return false;
}

export interface PhilConnectorCardProps {
  providerKey: string;
  providerName: string;
  domain?: string;
  authMode?: ConnectorAuthMode;
  authKind?: 'vault_credentials' | 'oauth' | 'plaid_link';
  nonprofitId?: string | null;
  custody?: StagedConnectorCustody;
  allowApprove?: boolean;
  compact?: boolean;
  statusState?: ConnectorCardStatusState;
  statusLabel?: string;
  onToggleCustody?: () => void;
  onStartPort?: () => void;
  onOAuthConnect?: (providerKey: string) => void;
  onSaveApiKey?: (payload: Record<string, string>) => Promise<{ error?: unknown } | void> | void;
  onConnected?: (providerKey: string) => void;
  cardTestId?: string;
  actionTestId?: string;
  statusTestId?: string;
  custodyTestId?: string;
  /** Org vault grants; when present the card resolves shared access for `role`. */
  orgGrants?: readonly OrgConnectorGrant[];
  role?: PhilStakeholderRole;
  onRequestOrgAccess?: (providerKey: string) => void;
}

export function PhilConnectorCard(props: PhilConnectorCardProps): React.ReactElement {
  const {
    providerKey,
    providerName,
    domain,
    authKind,
    nonprofitId,
    custody,
    compact = false,
  } = props;
  const { allowApprove = true, statusState = 'needs_auth', statusLabel, orgGrants } = props;
  const { onToggleCustody, onStartPort, onOAuthConnect, onSaveApiKey, onConnected } = props;
  const { cardTestId, actionTestId, statusTestId, custodyTestId, onRequestOrgAccess } = props;
  const { authMode: explicitAuthMode, role = 'ed_admin' } = props;
  const slug = resolveVaultConnectorSlug(providerKey);
  const spec = resolveConnectorCardSpec(slug, providerName);
  const authMode = resolveConnectorAuthMode(slug, { authMode: explicitAuthMode, authKind });
  const [activeModal, setActiveModal] = useState<'api_key' | 'browser_login' | null>(null);
  const access = orgGrants ? resolveConnectorAccessForRole(slug, role, orgGrants) : null;
  const sharedGrant = access?.mode === 'shared_via_org' ? access.grant : undefined;
  const requestAccess = access?.mode === 'request_org_access';
  const isNeedsAuth = statusState === 'needs_auth';
  const cLabel = custody === 'mirrored' ? 'Live Mirror' : 'Port & Adopt';
  const actDisabled =
    !allowApprove || (!isNeedsAuth && (!nonprofitId?.trim() || statusState === 'porting'));
  const handleConnect = () => {
    if (authMode !== 'oauth') {
      setActiveModal(authMode);
      return;
    }
    if (onOAuthConnect) onOAuthConnect(slug);
    else launchOAuthConnector(slug, spec.name, custody);
  };
  const handleAction = () => (isNeedsAuth ? handleConnect() : onStartPort?.());
  const onActionClick = requestAccess
    ? () => onRequestOrgAccess?.(slug)
    : sharedGrant
      ? onStartPort
      : handleAction;
  const actionLabel = requestAccess ? (
    'Request org access'
  ) : sharedGrant ? (
    'Access Ready'
  ) : isNeedsAuth ? (
    'Connect'
  ) : (
    <>
      <Play size={11} /> {statusState === 'porting' ? 'Porting...' : 'Start port'}
    </>
  );
  const vaultAction: StagedVaultLoginAction = {
    kind: 'platform_vault_login',
    providerKey: slug,
    providerName: spec.name,
    domain: domain?.trim() || `${slug.replace(/[^a-z0-9-]/g, '') || 'provider'}.com`,
    syncSummary: null,
    authMode,
    ...(custody ? { custody } : {}),
  };
  const AuthIcon = authMode === 'oauth' ? ShieldCheck : authMode === 'api_key' ? KeyRound : Globe;
  return (
    <>
      <div
        data-testid={cardTestId ?? `phil-connector-card-${slug}`}
        data-auth-mode={authMode}
        className={compact ? stencil.cardCompact : stencil.card}
        style={compact ? undefined : S_STANDALONE}
      >
        <div className={stencil.cardLeft}>
          <ConnectorMark spec={spec} size={compact ? 32 : 38} />
          <div className={stencil.cardMeta}>
            <div className={stencil.titleRow}>
              <span className={compact ? stencil.titleCompact : stencil.title}>{spec.name}</span>
              <span data-testid={`phil-connector-auth-${slug}`} className={stencil.pill}>
                <AuthIcon size={11} /> {AUTH_BADGE_LABEL[authMode]}
              </span>
              {custody && onToggleCustody ? (
                <button
                  type="button"
                  disabled={!allowApprove || statusState === 'porting'}
                  data-testid={custodyTestId ?? `phil-connector-custody-${slug}`}
                  data-custody={custody}
                  aria-label={`Custody mode for ${spec.name}: ${cLabel}`}
                  onClick={onToggleCustody}
                  className={stencil.pillGold}
                >
                  {cLabel}
                </button>
              ) : null}
            </div>
            {!compact && spec.syncs ? <p className={stencil.subtitle}>{spec.syncs}</p> : null}
          </div>
        </div>
        <div className={stencil.cardActions}>
          {sharedGrant ? (
            <span data-testid={`phil-connector-shared-${slug}`} className={stencil.pillSuccess}>
              <Check size={11} /> Shared via Org (Approved)
              {` · Connected by ${sharedGrant.connectedByLabel} · ${sharedGrant.scopeSummary} · No login needed`}
            </span>
          ) : null}
          {statusLabel && !sharedGrant ? (
            <span
              data-testid={statusTestId ?? `phil-connector-status-${slug}`}
              className={statusState === 'reconciled' ? stencil.pillSuccess : stencil.pill}
            >
              {statusState === 'reconciled' ? <Check size={11} /> : null}
              {statusLabel}
            </span>
          ) : null}
          <button
            type="button"
            disabled={sharedGrant ? false : actDisabled}
            data-testid={actionTestId ?? `phil-connector-connect-${slug}`}
            onClick={onActionClick}
            className={statusState === 'reconciled' ? stencil.secondaryBtn : stencil.primaryBtn}
          >
            {actionLabel}
          </button>
        </div>
      </div>
      {activeModal === 'api_key' ? (
        <PhilConnectorApiKeyModal
          isOpen
          onClose={() => setActiveModal(null)}
          providerKey={slug}
          providerName={spec.name}
          spec={spec}
          nonprofitId={nonprofitId}
          custody={custody}
          onSaveApiKey={onSaveApiKey}
          onConnected={onConnected}
        />
      ) : null}
      {activeModal === 'browser_login' ? (
        <PhilVaultLoginModal
          isOpen
          onClose={() => setActiveModal(null)}
          nonprofitId={nonprofitId}
          action={vaultAction}
          initialView="login"
          onConnected={onConnected}
        />
      ) : null}
    </>
  );
}
