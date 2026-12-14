import { MlGlassPanel } from '@components/ui/MlGlassPanel/MlGlassPanel';
import { typography } from '@styles/tokens';

import { useProgramRecordRollup } from '../../hooks/useProgramRecordRollup';
import type { ProgramSurfaceModuleProps } from '../../registry/moduleRegistry';

const INK = 'var(--ml-color-text-primary, #111827)';
const MUTED = 'var(--ml-color-text-muted, #64748b)';

/**
 * Headline numbers, counted from the rows this program's tools have captured.
 *
 * This module used to render `config.metricIds` as a bullet list of the metric
 * IDS: the one component whose entire job is turning records into figures showed
 * the NAMES of the figures and read no record data at all.
 *
 * It now reads the rollup. Each configured metric names a tool, an aggregate and
 * a field, and resolves against what that tool actually holds. A metric whose
 * tool has no rows says "Not yet" rather than rendering a zero, because
 * unmeasured and zero are different facts.
 */

type MetricSpec = {
  label: string;
  moduleType: string;
  agg: 'count' | 'sum' | 'distinct';
  field?: string;
};

function parseMetrics(config: Record<string, unknown>): MetricSpec[] {
  const raw = config.metrics;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const e = entry as Record<string, unknown>;
    const moduleType = typeof e.moduleType === 'string' ? e.moduleType : '';
    if (!moduleType) return [];
    const agg = e.agg === 'sum' || e.agg === 'distinct' ? e.agg : 'count';
    return [
      {
        label: typeof e.label === 'string' && e.label.trim() ? e.label.trim() : moduleType,
        moduleType,
        agg,
        field: typeof e.field === 'string' ? e.field : undefined,
      },
    ];
  });
}

/** Every tool with rows, one headline each. The default when none is configured. */
function derivedMetrics(byType: Record<string, { count: number }>): MetricSpec[] {
  return Object.keys(byType).map((moduleType) => ({
    label: moduleType.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
    moduleType,
    agg: 'count' as const,
  }));
}

export function KpiStripModule({ module, programId }: ProgramSurfaceModuleProps) {
  const { rollup, loading } = useProgramRecordRollup(programId);
  const configured = parseMetrics(module.config as Record<string, unknown>);
  const metrics = configured.length > 0 ? configured : derivedMetrics(rollup.byType);

  return (
    <MlGlassPanel data-testid="program-module-kpi_strip">
      <div style={{ padding: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: typography.lg, fontWeight: 800, color: INK }}>
          {module.title}
        </h3>

        {loading ? (
          <p style={{ margin: '0.6rem 0 0', fontSize: typography.base, color: MUTED }}>
            Counting records
          </p>
        ) : metrics.length === 0 ? (
          <p style={{ margin: '0.6rem 0 0', fontSize: typography.base, color: MUTED }}>
            Nothing to count yet. Add a tool that captures rows and its numbers appear here.
          </p>
        ) : (
          <div
            style={{
              marginTop: '0.7rem',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '0.75rem',
            }}
          >
            {metrics.map((metric) => {
              const type = rollup.byType[metric.moduleType];
              const value = !type
                ? null
                : metric.agg === 'count'
                  ? type.count
                  : metric.agg === 'sum'
                    ? (type.sums[metric.field ?? ''] ?? null)
                    : (type.distinct[metric.field ?? ''] ?? null);
              return (
                <div
                  key={`${metric.label}-${metric.moduleType}-${metric.agg}`}
                  style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                >
                  <span
                    style={{
                      fontSize: typography.xs,
                      fontWeight: typography.bold,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: MUTED,
                    }}
                  >
                    {metric.label}
                  </span>
                  {value === null ? (
                    <span style={{ fontSize: typography.base, fontWeight: 700, color: MUTED }}>
                      Not yet
                    </span>
                  ) : (
                    <span
                      style={{
                        fontSize: typography['2xl'],
                        fontWeight: typography.extrabold,
                        color: INK,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {value.toLocaleString()}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </MlGlassPanel>
  );
}
