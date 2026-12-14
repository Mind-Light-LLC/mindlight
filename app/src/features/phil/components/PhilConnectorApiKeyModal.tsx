// dialog-contract: exempt -- wrapped in <Modal> by PhilConnectorCard
import React, { useMemo, useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { integrationsApi } from '@api';
import { ConnectorMark } from '@components/ui/ConnectorMark';
import { Modal } from '@components/ui/Modal';
import type { ConnectorSpec } from '@config/integrations/catalog';
import type { StagedConnectorCustody } from '../runtime/stagedVaultLogin';
import { PHIL_CONNECT_CONFIRMED_EVENT } from './philConnectorPortingCard';
import stencil from './philConnectorStencil.module.css';

type FieldTuple = readonly [
  name: string,
  label: string,
  placeholder: string,
  secret?: boolean,
  optional?: boolean,
];
const KEY_FIELD: FieldTuple = ['apiKey', 'API key', 'Paste your API key', true];
const EXTRA_FIELDS: Readonly<Record<string, readonly FieldTuple[]>> = {
  neoncrm: [['orgId', 'Organization ID', 'Your Neon organization ID'], KEY_FIELD],
  submittable: [['apiUser', 'Account email', 'you@yournonprofit.org'], KEY_FIELD],
  donorbox: [
    ['apiUser', 'Account email (optional)', 'admin@yournonprofit.org', false, true],
    KEY_FIELD,
  ],
};

export interface PhilConnectorApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  providerKey: string;
  providerName: string;
  spec: ConnectorSpec;
  nonprofitId?: string | null;
  custody?: StagedConnectorCustody;
  onSaveApiKey?: (payload: Record<string, string>) => Promise<{ error?: unknown } | void> | void;
  onConnected?: (providerKey: string) => void;
}

export function PhilConnectorApiKeyModal(
  p: PhilConnectorApiKeyModalProps,
): React.ReactElement | null {
  const fields = useMemo(
    () => EXTRA_FIELDS[p.providerKey.toLowerCase()] ?? [KEY_FIELD],
    [p.providerKey],
  );
  const [vals, setVals] = useState<Record<string, string>>({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!p.isOpen) return null;
  const ready =
    !busy &&
    Boolean(p.onSaveApiKey || p.nonprofitId?.trim()) &&
    fields.every(([n, , , , opt]) => opt || (vals[n] ?? '').trim().length > 0);
  const fail = (raw: unknown) => {
    setErr(
      typeof raw === 'string' && raw.trim()
        ? raw
        : `Could not connect ${p.providerName}. Check your API key and try again.`,
    );
    setBusy(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setErr('');
    const payload = Object.fromEntries(
      fields.flatMap(([n, , , , opt]) => {
        const v = (vals[n] ?? '').trim();
        return !opt || v ? [[n, v]] : [];
      }),
    );
    try {
      if (p.onSaveApiKey) {
        const res = await p.onSaveApiKey(payload);
        if (res && res.error) {
          fail(res.error);
          return;
        }
      } else if (p.nonprofitId?.trim()) {
        const base = {
          nonprofitId: p.nonprofitId,
          provider: p.providerKey,
          fullSync: true,
          chunked: true,
          ...(p.custody ? { custody: p.custody } : {}),
        };
        const { error } = await integrationsApi.connectProvider({
          ...base,
          ...payload,
          saveToVault: true,
        });
        if (error) {
          fail(error);
          return;
        }
        void integrationsApi.syncConnector(base).catch(() => null);
        window.dispatchEvent(
          new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, {
            detail: { provider: p.providerKey, providerName: p.providerName, status: 'queued' },
          }),
        );
      }
      setBusy(false);
      p.onConnected?.(p.providerKey);
      p.onClose();
    } catch {
      fail(null);
    }
  };

  return (
    <Modal isOpen={p.isOpen} onClose={p.onClose} size="sm" aria-label={`Connect ${p.providerName}`}>
      <div
        data-testid={`phil-connector-apikey-modal-${p.providerKey}`}
        className={stencil.modalShell}
      >
        <div className={stencil.modalHeader}>
          <div className={stencil.modalHeaderLeft}>
            <ConnectorMark spec={p.spec} size={38} />
            <div className={stencil.cardMeta}>
              <h2 className={stencil.modalTitle}>Connect {p.providerName}</h2>
              <span className={stencil.modalSub}>
                <KeyRound size={12} /> API Key
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={p.onClose}
            aria-label="Close modal"
            className={stencil.closeBtn}
          >
            <X size={18} />
          </button>
        </div>
        <form onSubmit={(e) => void handleSubmit(e)} className={stencil.modalForm}>
          <div className={stencil.modalBody}>
            {fields.map(([name, label, placeholder, secret]) => {
              const id = `phil-apikey-${p.providerKey}-${name}`;
              return (
                <div key={name}>
                  <label htmlFor={id} className={stencil.fieldLabel}>
                    {label}
                  </label>
                  <div className={stencil.inputWrap}>
                    <input
                      id={id}
                      type={secret && !show ? 'password' : 'text'}
                      value={vals[name] ?? ''}
                      placeholder={placeholder}
                      onChange={(e) => setVals((prev) => ({ ...prev, [name]: e.target.value }))}
                      className={secret ? stencil.inputSecret : stencil.input}
                    />
                    {secret ? (
                      <button
                        type="button"
                        aria-label={show ? 'Hide API key' : 'Show API key'}
                        onClick={() => setShow((v) => !v)}
                        className={stencil.eyeBtn}
                      >
                        {show ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {err ? (
              <div role="alert" className={stencil.errorBox}>
                <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{err}</span>
              </div>
            ) : null}
          </div>
          <div className={stencil.modalFooter}>
            <div className={stencil.footerBtns}>
              <button type="button" onClick={p.onClose} className={stencil.secondaryBtn}>
                Cancel
              </button>
              <button type="submit" disabled={!ready} className={stencil.primaryBtn}>
                {busy ? 'Connecting...' : 'Save & connect'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}
