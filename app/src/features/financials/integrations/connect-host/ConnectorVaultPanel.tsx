import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Lock, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import {
  connectorVaultApi as vApi,
  type ConnectorTestResult,
  type ConnectorVaultItem,
  type ConnectorVaultSummaryResponse,
} from '@api/domains/connectorVaultApi';
import { useToast } from '@components/ui/Toast';
import { Modal } from '@components/ui/Modal';
import { CONNECTORS } from '@config/integrations/catalog';
import c from './connectorVault.module.css';
import { buildVaultCardView as view, formatVaultProviderName as fmt } from './connectorVaultModel';

export const vaultCss = { btn: c.btn, connectedBar: c.connectedBar };
export interface ConnectorVaultPanelProps {
  nonprofitId?: string | null;
  focusProvider?: string | null;
  isAdmin?: boolean;
  onBack?: () => void;
  onRotateKey?: (provider: string) => void;
  onChanged?: () => void;
}
type Act = 'test' | 'keep' | 'purge' | 'askPurge' | 'cancelPurge' | 'rotate';
type St = { data: ConnectorVaultSummaryResponse | null; loading: boolean; error: string | null };
type Ctx = Record<'busy' | 'purgeKey', string | null> &
  Record<'busyTest' | 'hasOrg' | 'canManage', boolean> & {
    onAct: (k: Act, it: ConnectorVaultItem) => void;
  };
const NAMES = new Map(CONNECTORS.map((s) => [s.key.toLowerCase(), s.name]));
const AIRGAP =
  'Encrypted API keys stay inside server-side Vault storage. Only masked last-4 hints reach your browser, and Phil only sees synced workspace records.';
const PAD: React.CSSProperties = { padding: '1.25rem', overflowY: 'auto', minHeight: 0 };
const ADM: [string, string, Act, string?][] = [
  ['rotate-btn', 'Rotate key', 'rotate'],
  ['disconnect-keep-btn', 'Disconnect (keep records)', 'keep'],
  ['disconnect-purge-btn', 'Disconnect & delete synced records', 'askPurge', 'danger'],
];
const btn = (id: string, lbl: string, onClick: () => void, off = false, tone?: string) => {
  const Ic = id.includes('test-btn')
    ? RefreshCw
    : id.includes('purge-btn')
      ? Trash2
      : id.includes('back')
        ? ArrowLeft
        : null;
  const p = { type: 'button' as const, className: c.btn, disabled: off, onClick };
  return (
    <button key={id} {...p} data-tone={tone} data-testid={id}>
      {Ic && <Ic size={12} aria-hidden="true" />} {lbl}
    </button>
  );
};
const {
  getConnectorVaultSummary: getSum,
  testConnector: runTest,
  disconnectWithOptions: runDisc,
} = vApi;

function renderCard(item: ConnectorVaultItem, ctx: Ctx, res?: ConnectorTestResult) {
  const p = item.provider;
  const v = view(item, NAMES);
  const bg = v.badge;
  const busy = ctx.busy === p;
  const rb = (s: string, l: string, k: Act, t?: string, off = busy) =>
    btn(`vault-${s}-${p}`, l, () => ctx.onAct(k, item), off, t);
  const bp = { className: c.opBadge, 'data-state': bg.state, title: bg.detail };
  const tl = ctx.busyTest && busy ? 'Testing...' : 'Test connection';
  return (
    <section key={item.connectorId || p} className={c.vaultCard} data-testid={`vault-item-${p}`}>
      <div className={c.spread}>
        <div>
          <h4 className={c.title}>{v.name}</h4>
          <div className={`${c.row} ${c.muted}`}>
            <span className={c.mono}>{item.keyHint ?? 'Stored in Vault'}</span>
            {v.meta.map((m) => (
              <span key={m}>{m}</span>
            ))}
          </div>
        </div>
        <span {...bp} data-testid={`vault-badge-${p}`}>
          <span aria-hidden="true">{bg.symbol}</span> {bg.label}
        </span>
      </div>
      {bg.state === 'failed' && item.verificationReason && (
        <div role="alert" className={c.muted}>
          {item.verificationReason}
        </div>
      )}
      <div className={c.surfaceBox} data-testid={`vault-phil-sees-${p}`}>
        <h5 className={c.sectionHeading}>What Phil Sees</h5>
        <div className={c.countGrid}>
          {v.counts.map(([k, n]) => (
            <div key={k} className={c.countTile}>
              <strong>{n}</strong>
              <span className={c.muted}>{k}</span>
            </div>
          ))}
        </div>
        {v.mapped.length > 0 && (
          <div className={c.row}>
            {v.mapped.map((m) => (
              <span key={m} className={c.fieldChip}>
                {m}
              </span>
            ))}
          </div>
        )}
        {v.samples.length > 0 ? (
          <ul className={c.sampleList}>
            {v.samples.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ) : (
          <span className={c.muted}>No records synced yet</span>
        )}
      </div>
      {res && (
        <ul className={c.listClean} data-testid={`vault-test-steps-${p}`}>
          {res.steps.map((s) => {
            const Ic = s.passed ? Check : AlertCircle;
            return (
              <li key={s.id} className={c.row}>
                <Ic size={14} aria-hidden="true" />
                <span>
                  <strong>{s.label}:</strong> {s.detail}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <div className={c.row}>
        {rb('test-btn', tl, 'test', 'primary', busy || !ctx.hasOrg)}
        {ctx.canManage && ADM.map(([s, l, k, t]) => rb(s, l, k, t))}
      </div>
      {ctx.canManage && ctx.purgeKey === p && (
        <div className={`${c.surfaceBox} ${c.confirmBox}`} data-testid={`vault-purge-confirm-${p}`}>
          <span>Remove {v.name} key and delete all synced records for this connector?</span>
          <div className={c.row}>
            {rb('purge-cancel-btn', 'Cancel', 'cancelPurge', undefined, false)}
            {rb('purge-confirm-btn', 'Confirm delete', 'purge', 'dangerSolid')}
          </div>
        </div>
      )}
    </section>
  );
}

/** Credential Vault inspection, live 3-step verification, and What Phil Sees panel. */
export const ConnectorVaultPanel: React.FC<ConnectorVaultPanelProps> = (props) => {
  const toast = useToast();
  const [st, setSt] = useState<St>({ data: null, loading: true, error: null });
  const [busy, setBusy] = useState<{ k: string; p: string } | null>(null);
  const [purgeKey, setPurgeKey] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, ConnectorTestResult>>({});
  const orgId = props.nonprofitId?.trim() ?? '';
  const focus = props.focusProvider?.trim() || undefined;
  const loadSummary = useCallback(async () => {
    if (!orgId) {
      setSt({ data: { airgapStatement: AIRGAP, items: [] }, loading: false, error: null });
      return;
    }
    setSt((p) => ({ ...p, loading: true, error: null }));
    try {
      const data = await getSum(orgId, focus);
      setSt({ data, loading: false, error: null });
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unable to load Vault.';
      setSt((p) => ({ ...p, loading: false, error }));
    }
  }, [orgId, focus]);

  useEffect(() => {
    setPurgeKey(null);
    void loadSummary();
  }, [loadSummary]);

  const handleAct = async (kind: Act, item: ConnectorVaultItem) => {
    const p = item.provider;
    if (kind === 'askPurge' || kind === 'cancelPurge') {
      setPurgeKey(kind === 'askPurge' ? p : null);
      return;
    }
    if (kind === 'rotate') {
      props.onRotateKey?.(p);
      return;
    }
    if (!orgId || busy) return;
    const name = fmt(p, NAMES);
    setBusy({ k: kind, p });
    try {
      let ok = false;
      let msg = '';
      if (kind === 'test') {
        const res = await runTest(orgId, p);
        setResults((prev) => ({ ...prev, [p]: res }));
        ok = res.operational;
        msg = ok ? `${name} connection check passed.` : res.reason || `${name} check failed.`;
      } else {
        const purge = kind === 'purge';
        const res = await runDisc(orgId, p, { purgeSyncedRecords: purge });
        setPurgeKey(null);
        ok = res.success;
        msg = !ok
          ? `Unable to disconnect ${name}.`
          : purge
            ? `${name} disconnected and synced records removed.`
            : `${name} disconnected. Existing records kept.`;
      }
      toast[ok ? 'success' : 'error'](msg);
      await loadSummary();
      props.onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Vault action failed.');
    } finally {
      setBusy(null);
    }
  };

  const items = st.data?.items ?? [];
  const ctx: Ctx = {
    busy: busy?.p ?? null,
    busyTest: busy?.k === 'test',
    hasOrg: Boolean(orgId),
    canManage: props.isAdmin !== false,
    purgeKey,
    onAct: (k, x) => void handleAct(k, x),
  };
  return (
    <div className={c.vaultRoot} data-testid="connector-vault-panel">
      <div className={c.spread}>
        <div>
          <h3 className={c.title}>Credential Vault &amp; What Phil Sees</h3>
          <p className={c.muted}>
            Verify live API access, inspect masked Vault keys, and audit read-only synced data.
          </p>
        </div>
        {props.onBack && btn('connector-vault-back-btn', 'Back to tools', props.onBack)}
      </div>
      {st.loading && !st.data && (
        <div role="status" className={c.surfaceBox} data-testid="connector-vault-loading">
          Checking Credential Vault status and synced record counts...
        </div>
      )}
      {!st.loading && st.error && (
        <div role="alert" className={c.surfaceBox} data-testid="connector-vault-error">
          <strong>Could not load Credential Vault.</strong>
          <span>{st.error}</span>
          <div className={c.row}>
            {btn('connector-vault-retry-btn', 'Retry', () => void loadSummary(), false, 'primary')}
          </div>
        </div>
      )}
      {!st.loading && !st.error && st.data && items.length === 0 && (
        <div className={c.surfaceBox} data-testid="connector-vault-empty">
          <div className={c.row}>
            <Lock size={15} aria-hidden="true" />
            <strong>No active Vault credentials yet.</strong>
          </div>
          <span>
            Encrypted API keys stay inside server-side Vault storage (••••last4 hint only) and never
            reach your browser or Phil.
          </span>
        </div>
      )}
      {!st.error && st.data && items.length > 0 && (
        <>
          <div
            className={c.surfaceBox}
            style={{ flexDirection: 'row' }}
            data-testid="connector-vault-airgap"
          >
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{st.data.airgapStatement || AIRGAP}</span>
          </div>
          <div className={c.col}>
            {items.map((it) => renderCard(it, ctx, results[it.provider]))}
          </div>
        </>
      )}
    </div>
  );
};

/** Modal wrapper used from Settings > Integrations. */
export const VaultModal: React.FC<
  ConnectorVaultPanelProps & { open: boolean; onClose: () => void }
> = ({ open, onClose, onRotateKey, ...props }) => {
  const rotate = onRotateKey ? (p: string) => (onClose(), onRotateKey(p)) : undefined;
  return (
    <Modal isOpen={open} onClose={onClose} size="lg" aria-label="Credential Vault">
      {open && (
        <div style={PAD}>
          <ConnectorVaultPanel {...props} onRotateKey={rotate} />
        </div>
      )}
    </Modal>
  );
};
