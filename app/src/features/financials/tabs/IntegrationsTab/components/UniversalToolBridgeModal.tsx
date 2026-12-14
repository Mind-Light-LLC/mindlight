// dialog-contract: exempt -- wrapped in <Modal> by IntegrationsTab/index.tsx
import React, { useRef, useState } from 'react';
import Papa from 'papaparse';
import { integrationsApi } from '@api';
import type { ConnectorSpec } from '@config/integrations/catalog';
import { FINANCIAL_TAB_ACCENT } from '../../../theme/financialGlassTheme';
import { LIGHT_CARD, STATUS_TINTS } from '../../../integrations/connectFieldTheme';
import { openBringAnything } from './BringAnything';

export type UniversalToolBridgeModalProps = {
  nonprofitId?: string | null;
  initialSpec?: ConnectorSpec | null;
  onComplete?: () => void;
  onClose?: () => void;
};

type EditableColumnRule = { sourceHeader: string; canonicalField: string };
type PreviewSummary = { matchedProfileKey: string; provenance: string; totalRows: number };
type CommitIntakeResponseData = {
  persisted?: boolean;
  persistedRowCount?: number;
  rowsWritten?: number;
  status?: string;
  counts?: Record<string, number>;
};

const DEFAULTS: Record<string, readonly [string, string]> = {
  givebutter: ['https://api.givebutter.com/v1', '/transactions'],
  donorbox: ['https://api.donorbox.org/v1', '/transactions'],
  zeffy: ['https://api.v1.zeffy.com', '/payments'],
  submittable: ['https://submittable-api.submittable.com', '/v4/submissions'],
};
const BUILTIN_SLUGS = new Set(['givebutter', 'zeffy', 'submittable']);
const API_INPUTS = [
  ['Capture Source', 'source'],
  ['Provider Slug', 'slug'],
  ['Endpoint Path', 'path'],
  ['Allowlisted Vendor HTTPS Base URL', 'baseUrl'],
  ['API Key', 'apiKey'],
  ['Sample Payload JSON (Aside or Probe)', 'sampleJson'],
] as const;

const ROW_STYLE: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 8 };
const BTN_STYLE = { background: LIGHT_CARD.panelFill, color: LIGHT_CARD.headingInk };
const PRIMARY_STYLE = { background: FINANCIAL_TAB_ACCENT, color: LIGHT_CARD.cardFill };
const ALERT_STYLE = { background: STATUS_TINTS.dangerFill, color: LIGHT_CARD.dangerInk };
const OK_STYLE = { background: STATUS_TINTS.successFill, color: LIGHT_CARD.successInk };

function buildDefaultSpec(slug: string, displayName: string, baseUrl: string, rawPath: string) {
  const path = rawPath.trim() || '/transactions';
  const fields = { source_id: 'id', donor_name: 'donor_name', amount_cents: 'amount' };
  return {
    slug: slug.trim().toLowerCase(),
    displayName,
    transport: 'rest_api_key',
    baseUrl: baseUrl.trim(),
    auth: { kind: 'header', header: 'Authorization', prefix: 'Bearer ', secretField: 'apiKey' },
    test: { path },
    pagination: { kind: 'page', pageParam: 'page', sizeParam: 'per_page', pageSize: 50 },
    entities: { donations: { path, itemsPath: 'data', fields, unmapped: { currency: 'USD' } } },
  };
}

function formatIntakeStatus(payload: CommitIntakeResponseData, rowCount: number, domain: string) {
  const entries = Object.entries(payload.counts ?? {}).filter(
    ([, c]) => typeof c === 'number' && c > 0,
  );
  const counted = entries.reduce((sum, [, c]) => sum + (c ?? 0), 0);
  const written =
    payload.persistedRowCount ?? payload.rowsWritten ?? (payload.persisted === true ? counted : 0);
  const persisted =
    payload.persisted === true && payload.status !== 'validated_preview_only' && written > 0;
  const summary = entries.length
    ? entries.map(([k, c]) => `${c} ${k}`).join(', ')
    : `${rowCount} ${domain} rows`;
  const text = persisted
    ? `Saved to canonical record: ${summary}.`
    : `Validated against the canonical schema (preview only, no rows written yet): ${summary}. Use the live CSV importer or a connected sync to persist rows until finance-orchestrator intake persistence is wired.`;
  return { text, persisted };
}

type ApiSpecProps = UniversalToolBridgeModalProps & {
  onStatus: (msg: string | null, persisted?: boolean) => void;
  onError: (msg: string | null) => void;
};

const ApiSpecSection = (p: ApiSpecProps) => {
  const { nonprofitId, initialSpec, onComplete, onStatus, onError } = p;
  const initSlug = initialSpec?.key ?? 'givebutter';
  const [initUrl, initPath] = DEFAULTS[initSlug] ?? DEFAULTS.givebutter;
  const [form, setForm] = useState({
    slug: initSlug,
    baseUrl: initUrl,
    path: initPath,
    apiKey: '',
    source: 'api_probe' as 'api_probe' | 'aside_browser',
    sampleJson: '',
  });
  const [samples, setSamples] = useState<Array<Record<string, unknown>>>([]);
  const [previewed, setPreviewed] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSpecAction = async (confirm: boolean) => {
    if (!nonprofitId) return;
    setBusy(true);
    onError(null);
    try {
      const slug = form.slug.trim().toLowerCase();
      const samplePayload = form.sampleJson.trim() ? JSON.parse(form.sampleJson) : undefined;
      const candidateSpec = BUILTIN_SLUGS.has(slug)
        ? undefined
        : buildDefaultSpec(slug, initialSpec?.name ?? slug, form.baseUrl, form.path);
      const fn = confirm
        ? integrationsApi.confirmConnectorSpecSynthesis
        : integrationsApi.previewConnectorSpecSynthesis;
      const res = await fn({
        nonprofitId,
        provider: slug,
        baseUrl: form.baseUrl.trim(),
        captureSource: form.source,
        ...(candidateSpec ? { candidateSpec } : {}),
        ...(samplePayload !== undefined ? { samplePayload } : {}),
      });
      if (res.error) throw new Error(String(res.error));
      const rawSamples = ((res.data ?? {}) as Record<string, unknown>).sampleRecords;
      if (!confirm) {
        setSamples(Array.isArray(rawSamples) ? (rawSamples as Array<Record<string, unknown>>) : []);
        setPreviewed(true);
        return;
      }
      const apiKey = form.apiKey.trim();
      if (apiKey) {
        await integrationsApi.connectProvider({ nonprofitId, provider: slug, apiKey });
        void integrationsApi.syncConnector({ nonprofitId, provider: slug, fullSync: true });
      }
      onStatus(`Saved confirmed ConnectorSpec for ${slug} and started live sync.`, true);
      onComplete?.();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not process connector spec');
    } finally {
      setBusy(false);
    }
  };

  const onField = (k: keyof typeof form, v: string) => {
    if (k === 'slug') {
      const pair = DEFAULTS[v.trim().toLowerCase()];
      setForm((s) => ({
        ...s,
        slug: v,
        baseUrl: pair?.[0] ?? s.baseUrl,
        path: pair?.[1] ?? s.path,
      }));
    } else if (k === 'source') {
      setForm((s) => ({ ...s, source: v === 'aside_browser' ? 'aside_browser' : 'api_probe' }));
    } else setForm((s) => ({ ...s, [k]: v }));
  };

  return (
    <div>
      {API_INPUTS.map(([label, key]) => (
        <label key={label} style={ROW_STYLE}>
          {label}
          <input
            aria-label={label}
            value={form[key]}
            onChange={(e) => onField(key, e.target.value)}
          />
        </label>
      ))}
      {samples.length > 0 && (
        <div data-testid="spec-sample-preview">
          <strong>3-Row Canonical Mapping Preview ({form.source})</strong>
          {samples.map((rec, idx) => (
            <div key={idx} style={ROW_STYLE}>
              <span>{String(rec._entity ?? 'record')}</span>
              <code>{JSON.stringify(rec)}</code>
            </div>
          ))}
        </div>
      )}
      <div style={ROW_STYLE}>
        <button type="button" onClick={() => void handleSpecAction(false)} style={BTN_STYLE}>
          Validate Spec
        </button>
        <button
          type="button"
          disabled={busy || !previewed}
          onClick={() => void handleSpecAction(true)}
          style={PRIMARY_STYLE}
        >
          Confirm Spec & Connect
        </button>
      </div>
    </div>
  );
};

export const UniversalToolBridgeModal = (p: UniversalToolBridgeModalProps) => {
  const { nonprofitId, initialSpec, onComplete, onClose } = p;
  const [mode, setMode] = useState<'import' | 'api'>('import');
  const [domain, setDomain] = useState('grant');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [rules, setRules] = useState<EditableColumnRule[]>([]);
  const [preview, setPreview] = useState<PreviewSummary | null>(null);
  const [status, setStatus] = useState<{ text: string; persisted: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reportStatus = (msg: string | null, persisted = false) =>
    setStatus(msg ? { text: msg, persisted } : null);

  const runPreview = async (
    nextH: string[],
    nextR: Array<Record<string, unknown>>,
    nextD: string,
  ) => {
    if (!nonprofitId || !nextH.length) return;
    setBusy(true);
    setErrorMessage(null);
    setStatus(null);
    try {
      const res = await integrationsApi.previewModelIntake({
        nonprofitId,
        headers: nextH,
        rows: nextR,
        domain: nextD,
      });
      if (res.error) throw new Error(String(res.error));
      const data = (res.data ?? {}) as Record<string, unknown>;
      const rawRules = (data.proposedProfile as Record<string, unknown> | undefined)?.rules;
      const list = (Array.isArray(rawRules) ? rawRules : []) as Array<Record<string, unknown>>;
      setRules(
        nextH.map((h) => {
          const m = list.find(
            (r) => String(r.sourceHeader ?? '').toLowerCase() === h.toLowerCase(),
          );
          return {
            sourceHeader: h,
            canonicalField: m ? String(m.canonicalField ?? 'SKIP') : 'external_id',
          };
        }),
      );
      setPreview({
        matchedProfileKey: String(data.matchedProfileKey ?? `${nextD}_custom`),
        provenance: String(data.provenance ?? 'model_proposed'),
        totalRows: nextR.length,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  };

  const onFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = Papa.parse<Record<string, string>>(await file.text(), {
        header: true,
        skipEmptyLines: true,
      });
      const cleanR = (parsed.data ?? []).filter((r) =>
        Object.values(r).some((v) => String(v ?? '').trim().length > 0),
      );
      const cleanH = parsed.meta.fields?.filter(Boolean) ?? [];
      if (!cleanH.length || !cleanR.length) {
        setErrorMessage('No tabular rows found in this file.');
        return;
      }
      setHeaders(cleanH);
      setRows(cleanR);
      await runPreview(cleanH, cleanR, domain);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not read CSV file');
    }
  };

  const handleValidateIntake = async () => {
    if (!nonprofitId || !headers.length || !rows.length) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const profile = {
        key: preview?.matchedProfileKey ?? `custom_${domain}`,
        label: initialSpec?.name ?? 'Universal Intake',
        domain,
        rules: rules.filter((r) => r.canonicalField && r.canonicalField !== 'SKIP'),
      };
      const res = await integrationsApi.commitCanonicalIntake({
        nonprofitId,
        headers,
        rows,
        domain,
        profile,
      });
      if (res.error) throw new Error(String(res.error));
      const next = formatIntakeStatus(
        (res.data ?? {}) as CommitIntakeResponseData,
        rows.length,
        domain,
      );
      setStatus(next);
      if (next.persisted) onComplete?.();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Validation failed');
    } finally {
      setBusy(false);
    }
  };

  const onDomainChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDomain(e.target.value);
    if (headers.length) void runPreview(headers, rows, e.target.value);
  };
  const onAskPhil = () => {
    openBringAnything(initialSpec ?? undefined);
    onClose?.();
  };
  const updateRule = (idx: number, nextField: string) =>
    setRules((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, canonicalField: nextField } : it)),
    );

  return (
    <div style={{ padding: '1.25rem', color: LIGHT_CARD.ink }}>
      <div style={ROW_STYLE}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', color: LIGHT_CARD.headingInk }}>
            {initialSpec ? `Connect or Import ${initialSpec.name}` : 'Universal Tool & Data Bridge'}
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: LIGHT_CARD.mutedInk }}>
            Validate exports against the Nonprofit Canonical Model or connect a live API spec with
            human review.
          </p>
        </div>
        <button type="button" onClick={onAskPhil} style={BTN_STYLE}>
          Ask Phil instead
        </button>
      </div>
      <div style={ROW_STYLE}>
        <button type="button" onClick={() => setMode('import')} style={BTN_STYLE}>
          Map Export (All 10 NCM Domains)
        </button>
        <button type="button" onClick={() => setMode('api')} style={BTN_STYLE}>
          Live API Spec Synthesis
        </button>
      </div>
      {errorMessage && (
        <div role="alert" style={ALERT_STYLE}>
          {errorMessage}
        </div>
      )}
      {mode === 'import' ? (
        <div>
          <div style={ROW_STYLE}>
            <input aria-label="Canonical Domain" value={domain} onChange={onDomainChange} />
            <button type="button" onClick={() => fileInputRef.current?.click()} style={BTN_STYLE}>
              Choose CSV Export
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              aria-label="Upload CSV export"
              hidden
              onChange={onFileInput}
            />
          </div>
          {preview && (
            <div>
              <div style={ROW_STYLE}>
                <strong>
                  Profile: {preview.matchedProfileKey} ({preview.totalRows} rows)
                </strong>
                <span>Provenance: {preview.provenance}</span>
              </div>
              {rules.map((rule, idx) => (
                <div key={rule.sourceHeader} style={ROW_STYLE}>
                  <span>{rule.sourceHeader}</span>
                  <input
                    aria-label={`Map ${rule.sourceHeader}`}
                    value={rule.canonicalField}
                    onChange={(e) => updateRule(idx, e.target.value)}
                  />
                </div>
              ))}
              <button
                type="button"
                disabled={busy || !rows.length}
                onClick={handleValidateIntake}
                style={PRIMARY_STYLE}
              >
                {busy ? 'Validating...' : 'Validate Canonical Mapping (Preview Only)'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <ApiSpecSection {...p} onStatus={reportStatus} onError={setErrorMessage} />
      )}
      {status && (
        <div role="status" style={status.persisted ? OK_STYLE : BTN_STYLE}>
          {status.text}
        </div>
      )}
    </div>
  );
};

export default UniversalToolBridgeModal;
