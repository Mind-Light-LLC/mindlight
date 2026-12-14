import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { philLlmHealthApi, type PhilLlmHealthSnapshot } from '@api';
import s from './adminTelemetry.module.css';

export type PhilLlmHealthWidgetProps = {
  nonprofitId: string;
  /** Override the default 30s refresh cadence. Test-only escape hatch. */
  refreshMs?: number;
};

const DEFAULT_REFRESH_MS = 30_000;
const SUCCESS_THRESHOLD = 0.95;

const BUCKET_LABELS: Record<string, string> = {
  success: 'Success',
  rate_limit: 'Rate limit',
  api_key: 'API key',
  network: 'Network',
  workspace_access: 'Workspace access',
  auth: 'Auth',
  db_policy: 'DB policy',
  runtime_load: 'Runtime load',
  schema_drift: 'Schema drift',
  llm_provider: 'LLM provider',
  background_job: 'Background job',
  generic: 'Generic',
};

const labelForBucket = (bucket: string): string => BUCKET_LABELS[bucket] ?? bucket;
const formatPercent = (rate: number): string => `${(rate * 100).toFixed(1)}%`;
const formatUsd = (amount: number): string =>
  amount >= 0.01 ? `$${amount.toFixed(2)}` : amount > 0 ? `<$0.01` : '$0.00';

type FetchState =
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; snapshot: PhilLlmHealthSnapshot };

const PhilLlmHealthWidget = ({ nonprofitId, refreshMs }: PhilLlmHealthWidgetProps) => {
  const [state, setState] = useState<FetchState>({ kind: 'loading' });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const effectiveRefreshMs = refreshMs ?? DEFAULT_REFRESH_MS;

  const loadSnapshot = useCallback(async () => {
    try {
      const snapshot = await philLlmHealthApi.fetch(nonprofitId);
      if (!snapshot) {
        setState({ kind: 'empty' });
        return;
      }
      setState({ kind: 'ready', snapshot });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'failed to load Phil LLM health';
      setState({ kind: 'error', message });
    }
  }, [nonprofitId]);

  useEffect(() => {
    let cancelled = false;
    const safeLoad = async () => {
      await loadSnapshot();
      if (cancelled) return;
    };
    void safeLoad();
    intervalRef.current = setInterval(() => {
      void loadSnapshot();
    }, effectiveRefreshMs);
    return () => {
      cancelled = true;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [loadSnapshot, effectiveRefreshMs]);

  const handleRetry = useCallback(() => {
    setState({ kind: 'loading' });
    void loadSnapshot();
  }, [loadSnapshot]);

  const projectedHourlyCost = useMemo(() => {
    if (state.kind !== 'ready') return 0;
    return state.snapshot.total_cost_usd_estimate * 4;
  }, [state]);

  const successRateClass = useMemo(() => {
    if (state.kind !== 'ready' || state.snapshot.total_count === 0) return s.muted;
    return state.snapshot.success_rate >= SUCCESS_THRESHOLD ? s.toneGood : s.toneWarn;
  }, [state]);

  if (state.kind === 'loading') {
    return (
      <div data-testid="phil-llm-health-loading" className={s.card}>
        <h2 className={s.sectionTitle}>Phil LLM health</h2>
        <p className={s.subtitle}>Loading 15-minute rollup...</p>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div data-testid="phil-llm-health-error" className={s.errorBox}>
        <h2 className={s.sectionTitle}>Phil LLM health</h2>
        <p className={s.subtitle}>{state.message}</p>
        <button type="button" onClick={handleRetry} className={s.btnDanger}>
          Retry
        </button>
      </div>
    );
  }

  if (state.kind === 'empty') {
    return (
      <div data-testid="phil-llm-health-empty" className={s.card}>
        <h2 className={s.sectionTitle}>Phil LLM health</h2>
        <p className={s.subtitle}>No Phil activity in the last 15 minutes.</p>
      </div>
    );
  }

  const { snapshot } = state;
  const breakdownEntries = Object.entries(snapshot.bucket_breakdown).sort((a, b) => b[1] - a[1]);

  return (
    <div data-testid="phil-llm-health-ready" className={`${s.card} ${s.stackMd}`}>
      <div className={s.rowBetween}>
        <h2 className={s.sectionTitle} style={{ margin: 0 }}>
          Phil LLM health
        </h2>
        <span className={s.caption}>Last 15 minutes</span>
      </div>

      <section data-testid="phil-llm-health-success-rate">
        <div className={s.eyebrow}>Success rate</div>
        <div className={`${s.statValue} ${successRateClass}`}>
          {formatPercent(snapshot.success_rate)}
        </div>
        <div className={s.caption}>
          {snapshot.success_count} of {snapshot.total_count} calls
        </div>
      </section>

      <section data-testid="phil-llm-health-buckets">
        <div className={s.eyebrow}>Bucket breakdown</div>
        <ul className={s.stackSm} style={{ listStyle: 'none', padding: 0, margin: '0.5rem 0 0' }}>
          {breakdownEntries.length === 0 ? (
            <li className={s.caption}>No buckets recorded.</li>
          ) : (
            breakdownEntries.map(([bucket, count]) => (
              <li key={bucket} className={`${s.subCard} ${s.rowBetween}`}>
                <span>{labelForBucket(bucket)}</span>
                <span style={{ fontWeight: 600 }}>{count}</span>
              </li>
            ))
          )}
        </ul>
      </section>

      <section data-testid="phil-llm-health-cost">
        <div
          className={s.eyebrow}
          title="Estimate based on per-tier published prices. Working figure, not an audited financial number."
        >
          Estimated cost per hour
        </div>
        <div className={s.statValue}>{formatUsd(projectedHourlyCost)}</div>
        <div className={s.caption}>
          15-minute window estimate: {formatUsd(snapshot.total_cost_usd_estimate)}
        </div>
      </section>
    </div>
  );
};

export default PhilLlmHealthWidget;
