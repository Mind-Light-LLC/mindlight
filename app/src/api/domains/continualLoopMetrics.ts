import api from '@api/client';
import { utcDateOnly } from '@lib/orgLocalDate';
import type { VerificationLevel } from '@/types/philOutcome';

/**
 * CONTINUAL LOOP METRICS DOMAIN API (read-only)
 *
 * Backs the admin-telemetry ContinualLoopDashboard: a read-only health view of
 * Phil's continual-learning loop (Wave 3c of
 * docs/engineering/PHIL_CONTINUAL_LOOP_BUILD_PLAN.md).
 *
 * Reads (SELECT only; this domain never writes):
 *   - public.phil_action_outcomes      -> capture-rate proxy + L0..L4 distribution
 *   - public.phil_prediction_feedback   -> prediction drift + weighted-sample proxy
 *   - public.phil_online_grades         -> eval-score trend
 *   - public.phil_preferences           -> preference-corpus growth
 *
 * All four tables are RLS org-scoped with a platform-admin override, so a
 * platform admin reads the aggregate without an explicit org filter. None of
 * the columns read here hold donor PII (asserted in the table migrations); the
 * dashboard surfaces aggregates and distributions only.
 *
 * WINDOWING & EXACT COUNTS. Each read requests `{ count: 'exact' }` plus
 * `limit + 1` rows (slicing back to `limit`) so exact table counts never freeze
 * at `DEFAULT_LIMIT` (2,000) and any windowed sum or trend explicitly marks
 * `truncated: true` instead of masquerading as an all-time total.
 */

export type { VerificationLevel };

/** A daily-bucketed series point. `bucket` is a UTC YYYY-MM-DD date. */
export type LoopTrendPoint = {
  bucket: string;
  value: number;
  /** Set when the underlying table read hit the row window cap. */
  truncated?: boolean;
  windowLimit?: number;
  totalRows?: number;
};

/** L0..L4 counts. Every level is present (0 when unseen) so the panel is honest. */
export type VerificationLevelCounts = Record<VerificationLevel, number>;

export interface ContinualLoopMetrics {
  /** True when at least one underlying table exceeded the fetch window. */
  truncated?: boolean;
  /** Maximum rows sampled per table for windowed sums, means, and series. */
  windowLimit?: number;
  /** Graded-feedback rows over outcome rows. Uses exact counts when available. */
  outcomeCaptureRate: {
    withFeedback: number;
    total: number;
    rate: number;
    truncated?: boolean;
  };
  /**
   * effectiveSampleSize proxy: the sum of verification-weighted learning_weight
   * across the sampled feedback window. L0 carries near-zero weight by the
   * grader, so an L0-heavy corpus yields a deliberately small proxy.
   */
  weightedSampleProxy: {
    totalWeight: number;
    series: LoopTrendPoint[];
    truncated?: boolean;
    sampledRows?: number;
    totalRows?: number;
  };
  /** Mean divergence magnitude (lower is less drift). `series` is mean by day. */
  predictionDrift: {
    meanMagnitude: number;
    series: LoopTrendPoint[];
    truncated?: boolean;
    sampledRows?: number;
  };
  /** Eval health: mean overall score (0..1), pass rate, mean-overall-by-day. */
  evalScoreTrend: {
    meanOverall: number;
    passRate: number;
    series: LoopTrendPoint[];
    truncated?: boolean;
    sampledRows?: number;
  };
  /** Preference corpus: exact total rows (when returned) + cumulative window series. */
  preferenceGrowth: {
    total: number;
    series: LoopTrendPoint[];
    truncated?: boolean;
    sampledRows?: number;
    totalRows?: number;
  };
  /**
   * Verification ladder distribution of the outcomes the loop trains on.
   * `lowQualityShare` is the (L0 + L1) fraction across the sampled outcomes.
   */
  verificationLevels: {
    counts: VerificationLevelCounts;
    total: number;
    lowQualityShare: number;
    truncated?: boolean;
    sampledRows?: number;
  };
}

const VERIFICATION_LEVELS: readonly VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];
const DEFAULT_LIMIT = 2000;

type OutcomeRow = { verification_level: VerificationLevel; recorded_at: string };
type FeedbackRow = { learning_weight: number; magnitude: number; created_at: string };
type GradeRow = { overall: number; passed: boolean; created_at: string };
type PreferenceRow = { created_at: string };

type ReadWindow<T> = {
  rows: T[];
  totalCount: number;
  exactCount: number | null;
  truncated: boolean;
};

const isVerificationLevel = (value: unknown): value is VerificationLevel =>
  typeof value === 'string' && VERIFICATION_LEVELS.includes(value as VerificationLevel);

const toUtcDay = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'unknown' : utcDateOnly(d);
};

const emptyLevelCounts = (): VerificationLevelCounts => ({ L0: 0, L1: 0, L2: 0, L3: 0, L4: 0 });

/** Group rows by UTC day and reduce each day's values into one number. */
const seriesBy = (
  rows: { day: string; value: number }[],
  reduce: (values: number[]) => number,
): LoopTrendPoint[] => {
  const byDay = new Map<string, number[]>();
  for (const { day, value } of rows) {
    const bucket = byDay.get(day) ?? [];
    bucket.push(value);
    byDay.set(day, bucket);
  }
  return [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([bucket, values]) => ({ bucket, value: reduce(values) }));
};

/** Turn a per-day total series into a running cumulative series. */
const cumulative = (points: LoopTrendPoint[]): LoopTrendPoint[] => {
  let running = 0;
  return points.map((p) => {
    running += p.value;
    return { bucket: p.bucket, value: running };
  });
};

/** Attach window metadata to series points only when the source window truncated. */
const annotateTruncatedSeries = <T>(
  points: LoopTrendPoint[],
  window: ReadWindow<T>,
): LoopTrendPoint[] => {
  if (!window.truncated) return points;
  return points.map((point) => ({
    ...point,
    truncated: true,
    windowLimit: window.rows.length,
    ...(window.exactCount !== null ? { totalRows: window.exactCount } : {}),
  }));
};

const mean = (values: number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, v) => sum + v, 0) / values.length;

const divergenceMagnitude = (raw: unknown): number => {
  if (raw && typeof raw === 'object' && 'magnitude' in raw) {
    const m = Number((raw as { magnitude: unknown }).magnitude);
    return Number.isFinite(m) ? Math.abs(m) : 0;
  }
  return 0;
};

const aggregate = (
  outcomes: ReadWindow<OutcomeRow>,
  feedback: ReadWindow<FeedbackRow>,
  grades: ReadWindow<GradeRow>,
  preferences: ReadWindow<PreferenceRow>,
  windowLimit: number,
): ContinualLoopMetrics => {
  const counts = emptyLevelCounts();
  for (const row of outcomes.rows) counts[row.verification_level] += 1;
  const sampledOutcomes = outcomes.rows.length;
  const lowQuality = counts.L0 + counts.L1;

  const totalWeight = feedback.rows.reduce((sum, f) => sum + f.learning_weight, 0);
  const weightSeries = annotateTruncatedSeries(
    cumulative(
      seriesBy(
        feedback.rows.map((f) => ({ day: toUtcDay(f.created_at), value: f.learning_weight })),
        (values) => values.reduce((sum, v) => sum + v, 0),
      ),
    ),
    feedback,
  );

  const driftSeries = annotateTruncatedSeries(
    seriesBy(
      feedback.rows.map((f) => ({ day: toUtcDay(f.created_at), value: f.magnitude })),
      mean,
    ),
    feedback,
  );

  const evalSeries = annotateTruncatedSeries(
    seriesBy(
      grades.rows.map((g) => ({ day: toUtcDay(g.created_at), value: g.overall })),
      mean,
    ),
    grades,
  );
  const passCount = grades.rows.filter((g) => g.passed).length;

  const prefSeries = annotateTruncatedSeries(
    cumulative(
      seriesBy(
        preferences.rows.map((p) => ({ day: toUtcDay(p.created_at), value: 1 })),
        (values) => values.reduce((sum, v) => sum + v, 0),
      ),
    ),
    preferences,
  );

  const captureTruncated =
    (outcomes.truncated && outcomes.exactCount === null) ||
    (feedback.truncated && feedback.exactCount === null);

  return {
    truncated:
      outcomes.truncated || feedback.truncated || grades.truncated || preferences.truncated,
    windowLimit,
    outcomeCaptureRate: {
      withFeedback: feedback.totalCount,
      total: outcomes.totalCount,
      rate: outcomes.totalCount === 0 ? 0 : feedback.totalCount / outcomes.totalCount,
      truncated: captureTruncated,
    },
    weightedSampleProxy: {
      totalWeight,
      series: weightSeries,
      truncated: feedback.truncated,
      sampledRows: feedback.rows.length,
      ...(feedback.exactCount !== null ? { totalRows: feedback.exactCount } : {}),
    },
    predictionDrift: {
      meanMagnitude: mean(feedback.rows.map((f) => f.magnitude)),
      series: driftSeries,
      truncated: feedback.truncated,
      sampledRows: feedback.rows.length,
    },
    evalScoreTrend: {
      meanOverall: mean(grades.rows.map((g) => g.overall)),
      passRate: grades.rows.length === 0 ? 0 : passCount / grades.rows.length,
      series: evalSeries,
      truncated: grades.truncated,
      sampledRows: grades.rows.length,
    },
    preferenceGrowth: {
      total: preferences.totalCount,
      series: prefSeries,
      truncated: preferences.truncated,
      sampledRows: preferences.rows.length,
      ...(preferences.exactCount !== null ? { totalRows: preferences.exactCount } : {}),
    },
    verificationLevels: {
      counts,
      total: outcomes.totalCount,
      lowQualityShare: sampledOutcomes === 0 ? 0 : lowQuality / sampledOutcomes,
      truncated: outcomes.truncated,
      sampledRows: sampledOutcomes,
    },
  };
};

async function read<T>(
  table: string,
  columns: string,
  orderColumn: string,
  limit: number,
  map: (row: Record<string, unknown>) => T,
): Promise<ReadWindow<T>> {
  const { data, error, count } = await api.supabase
    .from(table)
    .select(columns, { count: 'exact' })
    .order(orderColumn, { ascending: false })
    .limit(limit + 1);
  if (error) {
    throw new Error(`continual loop metrics: ${table} read failed: ${error.message}`);
  }
  const rawRows = Array.isArray(data) ? data : [];
  const hasExtraProbeRow = rawRows.length > limit;
  const slicedRows = hasExtraProbeRow ? rawRows.slice(0, limit) : rawRows;
  const rows = slicedRows.map((row) => map(row as unknown as Record<string, unknown>));
  const exactCount =
    typeof count === 'number' && Number.isFinite(count) && count >= rows.length
      ? Math.floor(count)
      : null;
  const truncated = hasExtraProbeRow || (exactCount !== null && exactCount > rows.length);

  return {
    rows,
    totalCount: exactCount ?? rows.length,
    exactCount,
    truncated,
  };
}

export const continualLoopMetricsApi = {
  /**
   * Read the four loop tables and aggregate into one health snapshot. Returns
   * null when every table is empty (drives the dashboard zero state). Throws on
   * the first read error with a labeled message. Read-only: no writes.
   */
  fetch: async (limit: number = DEFAULT_LIMIT): Promise<ContinualLoopMetrics | null> => {
    const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_LIMIT;

    const [outcomes, feedback, grades, preferences] = await Promise.all([
      read<OutcomeRow>(
        'phil_action_outcomes',
        'verification_level, recorded_at',
        'recorded_at',
        safeLimit,
        (row) => ({
          verification_level: isVerificationLevel(row.verification_level)
            ? row.verification_level
            : 'L0',
          recorded_at: String(row.recorded_at ?? ''),
        }),
      ),
      read<FeedbackRow>(
        'phil_prediction_feedback',
        'learning_weight, divergence, created_at',
        'created_at',
        safeLimit,
        (row) => ({
          learning_weight: Number(row.learning_weight ?? 0),
          magnitude: divergenceMagnitude(row.divergence),
          created_at: String(row.created_at ?? ''),
        }),
      ),
      read<GradeRow>(
        'phil_online_grades',
        'overall, passed, created_at',
        'created_at',
        safeLimit,
        (row) => ({
          overall: Number(row.overall ?? 0),
          passed: row.passed === true,
          created_at: String(row.created_at ?? ''),
        }),
      ),
      read<PreferenceRow>('phil_preferences', 'created_at', 'created_at', safeLimit, (row) => ({
        created_at: String(row.created_at ?? ''),
      })),
    ]);

    if (
      outcomes.totalCount === 0 &&
      feedback.totalCount === 0 &&
      grades.totalCount === 0 &&
      preferences.totalCount === 0
    ) {
      return null;
    }

    return aggregate(outcomes, feedback, grades, preferences, safeLimit);
  },
};
