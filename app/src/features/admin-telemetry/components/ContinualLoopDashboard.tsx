import { useContinualLoopMetrics } from './useContinualLoopMetrics';
import {
  formatNumber,
  formatPercent,
  MiniBars,
  Stat,
  VerificationDistribution,
} from './continualLoopWidgets';
import s from './adminTelemetry.module.css';

const ContinualLoopDashboard = () => {
  const { state, reload } = useContinualLoopMetrics();

  if (state.kind === 'loading') {
    return (
      <div data-testid="cl-loading" className={s.card}>
        <h2 className={s.sectionTitle}>Continual loop health</h2>
        <p className={s.subtitle}>Loading loop metrics...</p>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div data-testid="cl-error" className={s.errorBox}>
        <h2 className={s.sectionTitle}>Continual loop health</h2>
        <p className={s.subtitle}>{state.message}</p>
        <button type="button" onClick={reload} className={s.btnDanger}>
          Retry
        </button>
      </div>
    );
  }

  if (state.kind === 'empty') {
    return (
      <div data-testid="cl-empty" className={s.card}>
        <h2 className={s.sectionTitle}>Continual loop health</h2>
        <p className={s.subtitle}>
          No loop activity recorded yet. Once Phil-drafted actions have outcomes, predictions, eval
          grades, and preferences logged, the flywheel metrics appear here.
        </p>
      </div>
    );
  }

  const { metrics } = state;
  const drift = metrics.predictionDrift;
  const evals = metrics.evalScoreTrend;

  return (
    <div data-testid="cl-ready" className={s.stackMd}>
      <div className={s.twoCol}>
        <section data-testid="cl-panel-capture" className={s.card}>
          <Stat
            label="Outcome-capture rate"
            value={formatPercent(metrics.outcomeCaptureRate.rate)}
            sub={`${metrics.outcomeCaptureRate.withFeedback} graded of ${metrics.outcomeCaptureRate.total} outcomes`}
          />
        </section>

        <section data-testid="cl-panel-sample" className={s.card}>
          <Stat
            label="Weighted-sample proxy"
            value={formatNumber(metrics.weightedSampleProxy.totalWeight)}
            sub="effectiveSampleSize proxy: summed learning weight. L0 contributes near zero."
          />
          <MiniBars points={metrics.weightedSampleProxy.series} label="Weighted sample" />
        </section>

        <section data-testid="cl-panel-drift" className={s.card}>
          <Stat
            label="Prediction drift"
            value={formatNumber(drift.meanMagnitude)}
            sub="Mean divergence magnitude (lower is closer to reality)."
          />
          <MiniBars points={drift.series} label="Prediction drift" />
        </section>

        <section data-testid="cl-panel-eval" className={s.card}>
          <Stat
            label="Eval-score trend"
            value={formatPercent(evals.meanOverall)}
            sub={`Pass rate ${formatPercent(evals.passRate)} across graded runs.`}
          />
          <MiniBars points={evals.series} label="Eval score" />
        </section>

        <section data-testid="cl-panel-preferences" className={s.card}>
          <Stat
            label="Preference corpus"
            value={formatNumber(metrics.preferenceGrowth.total)}
            sub="Cumulative preference pairs mined for learning."
          />
          <MiniBars points={metrics.preferenceGrowth.series} label="Preference corpus" />
        </section>
      </div>

      <section data-testid="cl-panel-verification" className={s.card}>
        <div className={s.rowBetween} style={{ marginBottom: '0.75rem' }}>
          <h2 className={s.eyebrow} style={{ margin: 0 }}>
            Verification-level distribution
          </h2>
          <span className={s.caption}>{metrics.verificationLevels.total} outcomes</span>
        </div>
        <VerificationDistribution
          counts={metrics.verificationLevels.counts}
          total={metrics.verificationLevels.total}
          lowQualityShare={metrics.verificationLevels.lowQualityShare}
        />
      </section>
    </div>
  );
};

export default ContinualLoopDashboard;
