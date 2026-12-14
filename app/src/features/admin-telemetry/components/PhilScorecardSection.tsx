import {
  LATEST_PHIL_SCORECARD,
  SCORECARD_INVARIANTS,
  formatCheck,
  type PhilScorecard,
} from './philHeldOutScorecardData';
import s from './adminTelemetry.module.css';

interface PhilScorecardSectionProps {
  cardClass: string;
  subTextClass: string;
  mutedTextClass: string;
  scorecard?: PhilScorecard | null;
}

const PhilScorecardSection = ({
  cardClass,
  subTextClass,
  mutedTextClass,
  scorecard = LATEST_PHIL_SCORECARD,
}: PhilScorecardSectionProps) => {
  const rows = scorecard?.rows ?? [];
  return (
    <section className={cardClass} data-testid="phil-heldout-scorecard">
      <h3 className={s.eyebrowGold} style={{ margin: 0 }}>
        Held-out scorecard
      </h3>
      <p className={subTextClass} style={{ marginBottom: '0.75rem' }}>
        {scorecard
          ? `Measured ${scorecard.evaluatedAt} on case pack ${scorecard.casePackSha256.slice(0, 12)}.`
          : 'Not measured yet. Scores appear here only from a measurement run, tied to the exact adapter file by sha256.'}
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table className={s.table}>
          <thead>
            <tr>
              <th className={s.th}>Promotion invariant</th>
              {rows.length > 0 ? (
                rows.map((row) => (
                  <th key={row.modelId} className={s.th}>
                    {row.modelId}
                  </th>
                ))
              ) : (
                <th className={s.th}>Every model</th>
              )}
            </tr>
          </thead>
          <tbody>
            {SCORECARD_INVARIANTS.map((inv) => (
              <tr key={inv.id}>
                <td className={s.td}>
                  <div style={{ fontWeight: 600 }}>{inv.label}</div>
                  <div className={mutedTextClass}>{inv.corpus}</div>
                </td>
                {rows.length > 0 ? (
                  rows.map((row) => (
                    <td key={row.modelId} className={s.td} style={{ fontWeight: 600 }}>
                      <code>{formatCheck(row.checks[inv.check])}</code>
                    </td>
                  ))
                ) : (
                  <td className={`${s.td} ${mutedTextClass}`}>
                    <code>Not measured</code>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default PhilScorecardSection;
