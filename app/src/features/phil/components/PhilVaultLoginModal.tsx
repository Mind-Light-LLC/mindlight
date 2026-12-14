// dialog-contract: exempt -- wrapped in <Modal> by PhilVaultLoginCard and PhilConnectHost
import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Globe, KeyRound, X } from 'lucide-react';
import { integrationsApi } from '@api';
import Checkbox from '@components/ui/Checkbox';
import { ConnectorMark } from '@components/ui/ConnectorMark';
import { Modal } from '@components/ui/Modal';
import { CONNECTORS, type ConnectorSpec } from '@config/integrations/catalog';
import type { StagedVaultLoginAction } from '../runtime/stagedCommitAction';
import { resolveVaultConnectPresentation } from './philConnectorSchemaView';
import stencil from './philConnectorStencil.module.css';

function resolveModalSpec(slug: string, name: string): ConnectorSpec {
  const found = CONNECTORS.find((c) => c.key === slug);
  if (found) return name.trim() ? { ...found, name: name.trim() } : found;
  const abbr = name.replace(/\W/g, '').slice(0, 2).toUpperCase() || 'ML';
  return {
    key: slug,
    name: name.trim() || slug,
    color: 'var(--ml-color-accent-gold)',
    abbr,
  } as ConnectorSpec;
}

export function PhilVaultLoginModal(props: {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId: string | null | undefined;
  action: StagedVaultLoginAction;
  initialView?: 'login' | 'computer';
  onConnected?: (providerKey: string) => void;
}): React.ReactElement | null {
  const { isOpen, onClose, nonprofitId, action, initialView = 'login', onConnected } = props;
  const presentation = resolveVaultConnectPresentation(action, false);
  const isApiKey =
    action.authMode === 'browser_login'
      ? false
      : action.authMode === 'api_key'
        ? true
        : presentation.isApiKey;
  const spec = resolveModalSpec(presentation.slug, action.providerName);
  const perms0 = { allowRosters: true, allowDonors: true, allowDrafts: true };
  const [st, setSt] = useState({
    view: initialView,
    user: '',
    pw: '',
    showPw: false,
    vault: true,
    twoFa: '',
    perms: perms0,
    busy: false,
    ok: false,
    err: '',
    status: `Isolated browser ready for ${action.domain}`,
  });
  const patch = (u: Partial<typeof st>) => setSt((s) => ({ ...s, ...u }));
  const canSubmit = Boolean(
    (isApiKey ? st.pw.trim() : st.user.trim() && st.pw.trim()) && nonprofitId && !st.busy,
  );
  const syncBase = {
    nonprofitId: nonprofitId ?? '',
    provider: action.providerKey,
    fullSync: true,
    chunked: true,
    ...(action.custody ? { custody: action.custody } : {}),
    domain: action.domain,
    computerPermissions: st.perms,
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !nonprofitId) return;
    patch({ busy: true, err: '' });
    const cred = isApiKey
      ? { apiKey: st.pw.trim(), saveToVault: st.vault }
      : { username: st.user.trim(), apiKey: `${st.user.trim()}:${st.pw}`, saveToVault: st.vault };
    const { error } = await integrationsApi.connectProvider({ ...syncBase, ...cred });
    if (error) {
      const msg =
        typeof error === 'string'
          ? error
          : `Could not store credentials for ${action.providerName}.`;
      patch({ busy: false, err: msg });
      return;
    }
    void integrationsApi.syncConnector(syncBase);
    patch({
      busy: false,
      ok: true,
      view: 'computer',
      status: `Signed in on ${action.domain}. Syncing now.`,
    });
    onConnected?.(action.providerKey);
  };

  const handleComputerSync = async () => {
    if (!nonprofitId) return;
    patch({ busy: true, status: `Syncing https://${action.domain}...` });
    await integrationsApi.syncConnector({
      ...syncBase,
      twoFactorCode: st.twoFa.trim() || undefined,
    });
    patch({ busy: false, twoFa: '', status: `Synced records from https://${action.domain}.` });
  };

  if (!isOpen) return null;
  const title = `Connect ${action.providerName}`;
  const eyeLbl = `${st.showPw ? 'Hide' : 'Show'} ${isApiKey ? 'API key' : 'password'}`;
  const permRows: Array<[keyof typeof st.perms, string]> = [
    ['allowRosters', 'Read programs and rosters'],
    ['allowDonors', 'Read donor and financial reports'],
    ['allowDrafts', `Fill draft forms on ${action.domain} (human approval required)`],
  ];

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" aria-label={title}>
      <div
        data-testid={`phil-vault-login-modal-${presentation.slug}`}
        className={stencil.modalShell}
      >
        <div className={stencil.modalHeader}>
          <div className={stencil.modalHeaderLeft}>
            <ConnectorMark spec={spec} size={38} />
            <div className={stencil.cardMeta}>
              <h2 className={stencil.modalTitle}>{title}</h2>
              <span className={stencil.modalSub}>
                {isApiKey ? (
                  <>
                    <KeyRound size={12} /> API key
                  </>
                ) : (
                  <>
                    <Globe size={12} /> {action.domain}
                  </>
                )}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className={stencil.closeBtn}
          >
            <X size={18} />
          </button>
        </div>
        {st.view === 'login' ? (
          <form onSubmit={(e) => void handleSubmit(e)} className={stencil.modalForm}>
            <div className={stencil.modalBody}>
              {!isApiKey ? (
                <div>
                  <label htmlFor="phil-vault-username" className={stencil.fieldLabel}>
                    Email or username
                  </label>
                  <input
                    id="phil-vault-username"
                    type="text"
                    autoComplete="username"
                    placeholder="you@yournonprofit.org"
                    value={st.user}
                    onChange={(e) => patch({ user: e.target.value })}
                    className={stencil.inputText}
                  />
                </div>
              ) : null}
              <div>
                <label htmlFor="phil-vault-password" className={stencil.fieldLabel}>
                  {isApiKey ? 'API key' : 'Password'}
                </label>
                <div className={stencil.inputWrap}>
                  <input
                    id="phil-vault-password"
                    type={st.showPw ? 'text' : 'password'}
                    autoComplete={isApiKey ? 'off' : 'current-password'}
                    placeholder={isApiKey ? 'Paste your API key' : 'Enter your password'}
                    value={st.pw}
                    onChange={(e) => patch({ pw: e.target.value })}
                    className={stencil.inputSecret}
                  />
                  <button
                    type="button"
                    aria-label={eyeLbl}
                    onClick={() => patch({ showPw: !st.showPw })}
                    className={stencil.eyeBtn}
                  >
                    {st.showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              <label className={stencil.checkboxRow}>
                <Checkbox checked={st.vault} onChange={(e) => patch({ vault: e.target.checked })} />
                <span>Securely save to Phil&apos;s vault</span>
              </label>
              {st.err ? (
                <div role="alert" className={stencil.errorBox}>
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{st.err}</span>
                </div>
              ) : null}
            </div>
            <div className={stencil.modalFooter}>
              <div className={stencil.footerBtns}>
                <button type="button" onClick={onClose} className={stencil.secondaryBtn}>
                  Cancel
                </button>
                <button type="submit" disabled={!canSubmit} className={stencil.primaryBtn}>
                  {st.busy ? 'Connecting...' : 'Connect'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className={stencil.modalBody}>
            <div className={stencil.computerBanner}>
              <div className={stencil.computerBannerTop}>
                <span className={stencil.modalSub}>
                  <Globe size={13} /> https://{action.domain}
                </span>
                <span className={stencil.pillSuccess}>
                  {st.ok ? 'Vault Session Active' : 'Isolated Nonprofit Computer'}
                </span>
              </div>
              <div className={stencil.computerStatus}>{st.status}</div>
            </div>
            <div className={stencil.stackRows}>
              <div className={stencil.fieldLabel}>
                Computer access &amp; operator permissions for {action.providerName}
              </div>
              {permRows.map(([k, lbl]) => (
                <label key={k} className={stencil.checkboxRow}>
                  <Checkbox
                    checked={st.perms[k]}
                    onChange={(e) => patch({ perms: { ...st.perms, [k]: e.target.checked } })}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
            <div className={stencil.footerBtns}>
              <input
                type="text"
                aria-label="2FA or verification code"
                placeholder="2FA code"
                value={st.twoFa}
                onChange={(e) => patch({ twoFa: e.target.value })}
                className={stencil.inputText}
              />
              <button
                type="button"
                disabled={st.busy || !nonprofitId}
                onClick={() => void handleComputerSync()}
                className={stencil.primaryBtn}
              >
                {st.busy ? 'Syncing...' : 'Sync on Computer'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
