import type { LoopTrendPoint, VerificationLevelCounts } from '@api';
import type { VerificationLevel } from '@/types/philOutcome';
import s from './adminTelemetry.module.css';

export const formatPercent = (rate: number): string => `${(rate * 100).toFixed(1)}%`;
export const formatNumber = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2);

const formatCount = (value: number): string => Math.floor(value).toLocaleString('en-US');

const buildTruncationCopy = (noun: string, windowLimit?: number, totalRows?: number): string => {
  if (
    typeof windowLimit === 'number' &&
    windowLimit > 0 &&
    typeof totalRows === 'number' &&
    totalRows > windowLimit
  ) {
    return `Windowed to newest ${formatCount(windowLimit)} of ${formatCount(totalRows)} ${noun}; older history is excluded from windowed sums and trends.`;
  }
  if (typeof windowLimit === 'number' && windowLimit > 0) {
    return `Capped at newest ${formatCount(windowLimit)} ${noun}; not a complete all-time total.`;
  }
  return `Windowed sample; not a complete all-time total.`;
};

const VERIFICATION_ORDER: readonly VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];

const VERIFICATION_LABEL: Record<VerificationLevel, string> = {
  L0: 'L0 self-attested',
  L1: 'L1 single source',
  L2: 'L2 cross-source',
  L3: 'L3 documented',
  L4: 'L4 independently verified',
};

export type StatProps = {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'good' | 'warn';
  truncated?: boolean;
  windowLimit?: number;
  totalRows?: number;
};

const TONE_CLASS: Record<NonNullable<StatProps['tone']>, string> = {
  default: s.toneDefault,
  good: s.toneGood,
  warn: s.toneWarn,
};

export const Stat = ({
  label,
  value,
  sub,
  tone = 'default',
  truncated = false,
  windowLimit,
  totalRows,
}: StatProps) => (
  <div>
    <div className={s.eyebrow}>{label}</div>
    <div className={`${s.statValue} ${TONE_CLASS[tone]}`}>{value}</div>
    {sub ? <div className={s.caption}>{sub}</div> : null}
    {truncated ? (
      <div
        data-testid="cl-stat-truncated"
        className={`${s.caption} ${s.toneWarn}`}
        style={{ marginTop: '0.25rem', fontWeight: 600 }}
      >
        {buildTruncationCopy('rows', windowLimit, totalRows)}
      </div>
    ) : null}
  </div>
);

export type MiniBarsProps = {
  points: LoopTrendPoint[];
  label: string;
  truncated?: boolean;
  windowLimit?: number;
  totalRows?: number;
};

export const MiniBars = ({ points, label, truncated, windowLimit, totalRows }: MiniBarsProps) => {
  const truncatedPoint = points.find((p) => p.truncated === true);
  const isTruncated = truncated ?? Boolean(truncatedPoint);
  const resolvedWindow = windowLimit ?? truncatedPoint?.windowLimit;
  const resolvedTotal = totalRows ?? truncatedPoint?.totalRows;

  if (points.length === 0) {
    return (
      <div>
        <p className={s.caption} style={{ marginTop: '0.5rem' }}>
          No series data yet.
        </p>
        {isTruncated ? (
          <p
            data-testid="cl-series-truncated"
            className={`${s.caption} ${s.toneWarn}`}
            style={{ marginTop: '0.35rem', fontWeight: 600 }}
          >
            {buildTruncationCopy('rows', resolvedWindow, resolvedTotal)}
          </p>
        ) : null}
      </div>
    );
  }
  const max = Math.max(...points.map((p) => p.value), 0);
  return (
    <div>
      <div
        className={s.miniBarRow}
        role="img"
        aria-label={`${label} trend, ${points.length} points`}
      >
        {points.map((p) => {
          const heightPct = max > 0 ? Math.max(4, (p.value / max) * 100) : 4;
          return (
            <div
              key={p.bucket}
              title={`${p.bucket}: ${formatNumber(p.value)}`}
              className={s.miniBarCol}
              style={{ height: `${heightPct}%` }}
            />
          );
        })}
      </div>
      {isTruncated ? (
        <p
          data-testid="cl-series-truncated"
          className={`${s.caption} ${s.toneWarn}`}
          style={{ marginTop: '0.35rem', fontWeight: 600 }}
        >
          {buildTruncationCopy('rows', resolvedWindow, resolvedTotal)}
        </p>
      ) : null}
    </div>
  );
};

export type VerificationDistributionProps = {
  counts: VerificationLevelCounts;
  total: number;
  lowQualityShare: number;
  sampledRows?: number;
  truncated?: boolean;
};

const LOW_QUALITY_WARN_THRESHOLD = 0.5;

export const VerificationDistribution = ({
  counts,
  total,
  lowQualityShare,
  sampledRows,
  truncated,
}: VerificationDistributionProps) => {
  const warn = lowQualityShare >= LOW_QUALITY_WARN_THRESHOLD;
  const countedRows = VERIFICATION_ORDER.reduce((sum, level) => sum + counts[level], 0);
  const effectiveSampled = sampledRows ?? countedRows;
  const denominator = effectiveSampled > 0 ? effectiveSampled : total;
  const isTruncated = Boolean(truncated) || (effectiveSampled > 0 && total > effectiveSampled);

  return (
    <div>
      <ul className={s.stackSm} style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {VERIFICATION_ORDER.map((level) => {
          const count = counts[level];
          const share = denominator > 0 ? count / denominator : 0;
          return (
            <li
              key={level}
              data-testid={`cl-verification-${level}`}
              style={{ fontSize: '0.82rem' }}
            >
              <div className={s.rowBetween}>
                <span className={s.muted}>{VERIFICATION_LABEL[level]}</span>
                <span style={{ fontWeight: 600 }}>
                  {count} ({formatPercent(share)})
                </span>
              </div>
              <div className={s.barTrack}>
                <div
                  className={level === 'L0' || level === 'L1' ? s.barWarn : s.barGood}
                  style={{ width: `${Math.round(share * 100)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {isTruncated ? (
        <div
          data-testid="cl-verification-truncated"
          className={s.warnBox}
          style={{ marginTop: '0.75rem' }}
        >
          {buildTruncationCopy('outcomes', effectiveSampled, total)}
        </div>
      ) : null}
      <div
        data-testid="cl-verification-quality"
        className={warn ? s.warnBox : s.subCard}
        style={{ marginTop: '0.75rem' }}
      >
        {warn ? (
          <span>
            Weak signal: {formatPercent(lowQualityShare)} of outcomes are L0 or L1 (self-attested or
            single source). The loop is learning mostly from unverified claims. Treat the
            sample-size proxy as small and the eval trend with caution until higher verification
            levels grow.
          </span>
        ) : (
          <span>
            Low-quality (L0 + L1) share: {formatPercent(lowQualityShare)}. L0 is self-attested and
            carries near-zero learning weight by design, so it never inflates validated signal.
          </span>
        )}
      </div>
    </div>
  );
};
