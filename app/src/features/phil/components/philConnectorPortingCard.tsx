import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { integrationsApi } from '@api';
import {
  resolveVaultConnectorSlug,
  type StagedConnectorCustody,
} from '../runtime/stagedCommitAction';
import pStencil from './philConnectorPortingStencil.module.css';
import {
  PhilConnectorReconciledReceipt,
  PhilConnectorSchemaView,
  normalizeDiscoveredSchema,
  type DiscoveredConnectorSchema,
} from './philConnectorSchemaView';

export const PHIL_CONNECT_CONFIRMED_EVENT = 'phil-connect-confirmed';
export const PHIL_MINIMIZE_TO_CAPSULE_EVENT = 'ml-phil-minimize-to-capsule';
export type ConnectorPortingStage = 'connect' | 'map' | 'porting' | 'reconciled';

const ENTITIES =
  'contacts,constituents,donations,gifts,campaigns,grants,items,transactions,accounts'.split(',');
const DONE_ST = new Set(['success', 'degraded', 'completed']);
const BUSY_ST = new Set(['running', 'syncing', 'queued', 'pending', 'failed', 'error']);

const isRec = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === 'object' && !Array.isArray(v));
const asBag = (v: unknown) => (isRec(v) ? v : null);
const sumBag = (b: Record<string, number>) => Object.values(b).reduce((a, n) => a + n, 0);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const counts = (b: unknown): Record<string, number> =>
  isRec(b)
    ? Object.fromEntries(
        Object.entries(b).flatMap(([k, v]) =>
          typeof v === 'number' && Number.isFinite(v) && v >= 0 ? [[k, Math.floor(v)]] : [],
        ),
      )
    : {};

function parseSnap(res: unknown, slug: string) {
  const top = asBag(res);
  const d = asBag(top?.data) ?? top;
  const list = Array.isArray(d?.connections) ? d.connections.filter(isRec) : [];
  const c =
    asBag(d?.connection) ?? list.find((x) => String(x.provider ?? '').toLowerCase() === slug);
  const r = asBag(c?.latest_run) ?? asBag(c?.latestRun);
  const cur = asBag(r?.cursor_after) ?? asBag(r?.cursorAfter);
  const e0 = Array.isArray(r?.errors) ? r.errors[0] : null;
  return {
    runId: str(r?.id),
    runStatus: str(r?.status)?.toLowerCase() ?? null,
    connStatus: str(c?.status)?.toLowerCase() ?? null,
    src: counts(r?.source_totals ?? r?.sourceTotals),
    syn: counts(r?.synced_totals ?? r?.syncedTotals),
    sliceIdx: num(cur?.slice_index ?? cur?.sliceIndex),
    estSlices: num(cur?.estimated_slices ?? cur?.estimatedSlices),
    quarantined: Math.max(0, Math.floor(num(cur?.quarantined_count ?? cur?.quarantinedCount) ?? 0)),
    amount: num(cur?.reconciled_amount ?? cur?.reconciledAmount ?? r?.reconciled_amount),
    err: str(e0) ?? (isRec(e0) ? str(e0.message) : null),
  };
}
type PortSnap = ReturnType<typeof parseSnap>;
const EMPTY_SNAP = parseSnap(null, '');

function PortingStageBody(p: { snap: PortSnap; slug: string; name: string; destLabel: string }) {
  const [srcTot, synTot] = [sumBag(p.snap.src), sumBag(p.snap.syn)];
  const pct = srcTot > 0 ? Math.min(100, Math.round((synTot / srcTot) * 100)) : 0;
  const keys = [
    ...new Set([...ENTITIES, ...Object.keys(p.snap.src), ...Object.keys(p.snap.syn)]),
  ].filter((k) => p.snap.src[k] !== undefined || p.snap.syn[k] !== undefined);
  const head =
    p.snap.sliceIdx && p.snap.estSlices
      ? `PORTING LIVE · SLICE ${p.snap.sliceIdx} OF ${p.snap.estSlices} (20S CHECKPOINTS)`
      : 'PORTING LIVE IN BACKGROUND';
  const minDetail = { provider: p.slug, providerName: p.name, synced: synTot, total: srcTot };
  const onMin = () =>
    window.dispatchEvent(new CustomEvent(PHIL_MINIMIZE_TO_CAPSULE_EVENT, { detail: minDetail }));
  const summary =
    srcTot > 0
      ? `${synTot.toLocaleString()} of ${srcTot.toLocaleString()} records written to ${p.destLabel}`
      : `${synTot.toLocaleString()} records written so far`;

  return (
    <div className={pStencil.stageSection} data-testid="phil-connector-porting-stage">
      <div className={pStencil.cardTopRow}>
        <span className={pStencil.eyebrowSuccess}>
          <span aria-hidden="true" className={pStencil.statusDot} /> {head}
        </span>
        {srcTot > 0 ? <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{pct}%</span> : null}
      </div>
      <div>
        <div style={{ marginBottom: '0.25rem', fontSize: '0.75rem', fontWeight: 500 }}>
          {summary}
        </div>
        <div className={pStencil.progressTrack}>
          <div
            className={pStencil.progressBar}
            style={{ width: `${srcTot > 0 ? pct : synTot > 0 ? 35 : 12}%` }}
          />
        </div>
      </div>
      {keys.length > 0 ? (
        <div className={pStencil.twoColGrid}>
          {keys.map((k) => {
            const [sv, yv] = [p.snap.src[k] ?? 0, p.snap.syn[k] ?? 0];
            const lbl = k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');
            const txt =
              sv > 0 ? `${yv.toLocaleString()} / ${sv.toLocaleString()}` : yv.toLocaleString();
            return (
              <div key={k} className={pStencil.surfaceRow}>
                <span style={{ fontWeight: 500 }}>{lbl}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ color: 'var(--ml-color-text-muted)' }}>{txt}</span>
                  {sv > 0 && yv >= sv ? (
                    <Check
                      size={13}
                      aria-label={`${lbl} complete`}
                      data-testid={`porting-entity-done-${k}`}
                    />
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      <div className={pStencil.cardSubFooter}>
        <button type="button" onClick={onMin} className={pStencil.goldLinkBtn}>
          Minimize &amp; keep working -&gt;
        </button>
      </div>
    </div>
  );
}

export interface PortingTarget extends Record<
  'slug' | 'rawKey' | 'providerName' | 'destLabel' | 'destTab',
  string
> {
  custody?: StagedConnectorCustody;
}

const INIT_UI = {
  schema: null as DiscoveredConnectorSchema | null,
  busy: false,
  err: null as string | null,
  snap: EMPTY_SNAP,
};

export function PhilConnectorPortingCard(p: {
  target: PortingTarget;
  nonprofitId: string | null | undefined;
  allowApprove: boolean;
  connectTick: number;
  stage: ConnectorPortingStage;
  onStageChange: (next: ConnectorPortingStage) => void;
  onSaved: () => void;
}): React.ReactElement | null {
  const { target, nonprofitId, connectTick, stage, onStageChange, onSaved } = p;
  const { slug, rawKey, providerName, destLabel, destTab } = target;
  const [ui, setUi] = useState(INIT_UI);
  const patch = useCallback((u: Partial<typeof ui>) => setUi((s) => ({ ...s, ...u })), []);
  const lastTick = useRef(0);

  const discoverSchema = useCallback(async () => {
    onSaved();
    if (!nonprofitId || typeof integrationsApi.discoverConnectorSchema !== 'function') {
      if (nonprofitId && typeof integrationsApi.getConnectorStatus === 'function')
        onStageChange('porting');
      return;
    }
    patch({ busy: true, err: null });
    const schemaErr = `Could not inspect ${providerName} schema. Retry or port directly.`;
    try {
      const res = await integrationsApi.discoverConnectorSchema({ nonprofitId, provider: slug });
      const bad = isRec(res) && Boolean(res.error);
      const parsed = bad ? null : normalizeDiscoveredSchema(res);
      setUi((s) => ({
        ...s,
        busy: false,
        schema: parsed ?? s.schema,
        err: bad ? schemaErr : null,
      }));
      if (bad || parsed) onStageChange('map');
      else if (typeof integrationsApi.getConnectorStatus === 'function') onStageChange('porting');
    } catch {
      patch({ busy: false, err: schemaErr });
      onStageChange('map');
    }
  }, [nonprofitId, onSaved, onStageChange, patch, providerName, slug]);

  useEffect(() => {
    if (connectTick > lastTick.current) {
      lastTick.current = connectTick;
      void discoverSchema();
    }
    const onEvt = (ev: Event) => {
      const prov = String((ev as CustomEvent<{ provider?: string }>).detail?.provider ?? '');
      if (prov && (resolveVaultConnectorSlug(prov) === slug || prov.toLowerCase() === rawKey))
        void discoverSchema();
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvt);
    return () => window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvt);
  }, [connectTick, discoverSchema, rawKey, slug]);

  useEffect(() => {
    if (
      stage !== 'porting' ||
      !nonprofitId ||
      typeof integrationsApi.getConnectorStatus !== 'function'
    )
      return undefined;
    let live = true;
    const poll = async () => {
      try {
        const next = parseSnap(await integrationsApi.getConnectorStatus(nonprofitId, slug), slug);
        if (!live) return;
        const st = next.runStatus ?? '';
        const bad = st === 'failed' || st === 'error';
        setUi((s) => ({
          ...s,
          snap: next,
          err: bad ? (next.err ?? `Porting paused on ${providerName}.`) : s.err,
        }));
        if (DONE_ST.has(st) || (next.connStatus === 'connected' && Boolean(st) && !BUSY_ST.has(st)))
          onStageChange('reconciled');
      } catch {
        if (live) patch({ err: `Status check paused for ${providerName}.` });
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [nonprofitId, onStageChange, patch, providerName, slug, stage]);

  const approveSchema = async (o: { includeCustomFields: boolean; excludedFields: string[] }) => {
    if (!nonprofitId) return;
    patch({ busy: true, err: null });
    const res = await integrationsApi.syncConnector({
      nonprofitId,
      provider: slug,
      fullSync: true,
      chunked: true,
      ...(target.custody ? { custody: target.custody } : {}),
      ...(o.excludedFields.length > 0 ? { excludedFields: o.excludedFields } : {}),
      ...(!o.includeCustomFields ? { includeCustomFields: false } : {}),
    });
    const bad = isRec(res) && Boolean(res.error);
    patch({ busy: false, err: bad ? `Could not start ${providerName} port.` : null });
    if (!bad) onStageChange('porting');
  };

  if (!ui.err && stage === 'connect') return null;
  const onErr = () =>
    void (stage === 'map'
      ? approveSchema({ includeCustomFields: true, excludedFields: [] })
      : discoverSchema());
  const [sourceTotal, syncedTotal] = [sumBag(ui.snap.src), sumBag(ui.snap.syn)];
  const [reconciledAmount, quarantinedCount] = [ui.snap.amount, ui.snap.quarantined];
  const rec = {
    ...{ runId: ui.snap.runId, slug, sourceTotal, syncedTotal },
    ...{ reconciledAmount, quarantinedCount, destLabel, destTab },
  };
  return (
    <>
      {ui.err ? (
        <div role="alert" className={pStencil.errorAlertBar}>
          <span>{ui.err}</span>
          <button type="button" onClick={onErr} className={pStencil.errorAlertBtn}>
            {stage === 'map' ? 'Port directly' : 'Retry'}
          </button>
        </div>
      ) : null}
      {stage === 'map' && ui.schema ? (
        <PhilConnectorSchemaView
          schema={ui.schema}
          allowApprove={p.allowApprove}
          submitting={ui.busy}
          onApprove={(o) => void approveSchema(o)}
        />
      ) : null}
      {stage === 'porting' ? (
        <PortingStageBody snap={ui.snap} slug={slug} name={providerName} destLabel={destLabel} />
      ) : null}
      {stage === 'reconciled' ? <PhilConnectorReconciledReceipt data={rec} /> : null}
    </>
  );
}
