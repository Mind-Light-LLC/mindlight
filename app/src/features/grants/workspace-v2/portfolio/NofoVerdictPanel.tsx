import React from 'react';
import { CheckCircle2, XCircle, HelpCircle, AlertTriangle } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T, GRANTS_ACCENT, URGENT } from '../grantWorkspaceTokens';
import { verdictDetail, verdictHeadline, type MatchScore } from './nofoMatchScore';

export interface NofoVerdictPanelProps {
  score: MatchScore;
  /** The criteria we could not decide, verbatim. Shown so the gap is nameable. */
  openQuestions?: string[];
  /** Set when the eligibility run itself failed. Suppresses any score claim. */
  analysisError?: string | null;
}

const SUCCESS = 'var(--ml-color-success)';

function verdictColor(score: MatchScore, analysisError: string | null): string {
  if (analysisError) return T.muted;
  if (score.verdict === 'blocked') return URGENT;
  if (score.verdict === 'eligible') return SUCCESS;
  if (score.verdict === 'needs_review') return GRANTS_ACCENT;
  return T.muted;
}

function VerdictIcon({ score, error }: { score: MatchScore; error: string | null }) {
  const color = verdictColor(score, error);
  if (error) return <AlertTriangle size={22} color={color} aria-hidden />;
  if (score.verdict === 'blocked') return <XCircle size={22} color={color} aria-hidden />;
  if (score.verdict === 'eligible') return <CheckCircle2 size={22} color={color} aria-hidden />;
  if (score.verdict === 'needs_review') return <HelpCircle size={22} color={color} aria-hidden />;
  return <HelpCircle size={22} color={color} aria-hidden />;
}

/**
 * The answer: can this organization apply, and how much of the checklist is met.
 *
 * THE VERDICT LEADS, THE NUMBER FOLLOWS. Eligibility is not an average, so the
 * percentage is deliberately smaller and secondary to the headline. A blocked
 * grant shows its blocker first and the number in the muted position, because a
 * person who reads "90%" and starts writing has been actively misled by us into
 * spending a week on an application they cannot submit.
 *
 * The denominator is always on screen. "100%" from two decidable criteria out of
 * eleven is a different claim from "100%" out of eleven, and hiding which one you
 * are looking at is the easiest way to make this screen dishonest.
 *
 * A failed eligibility run shows NO score at all rather than a zero, and says so.
 */
const NofoVerdictPanel: React.FC<NofoVerdictPanelProps> = ({
  score,
  openQuestions = [],
  analysisError = null,
}) => {
  const color = verdictColor(score, analysisError);
  const showScore = !analysisError && score.pct !== null;

  return (
    <div data-testid="nofo-verdict-panel" data-verdict={analysisError ? 'error' : score.verdict}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.9rem' }}>
        <span style={{ flexShrink: 0, marginTop: '0.15rem' }}>
          <VerdictIcon score={score} error={analysisError} />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3
            style={{
              margin: 0,
              fontFamily: T.serif,
              fontSize: '1.35rem',
              lineHeight: 1.25,
              letterSpacing: '-0.018em',
              fontWeight: 600,
              color: T.ink,
            }}
          >
            {analysisError ? 'We could not finish the check' : verdictHeadline(score)}
          </h3>
          <p
            style={{
              margin: '0.35rem 0 0',
              fontSize: '0.88rem',
              lineHeight: 1.55,
              color: T.muted,
              fontFamily: T.font,
            }}
          >
            {analysisError
              ? 'Your application is saved either way. Open the workspace and review eligibility yourself before you start writing.'
              : verdictDetail(score)}
          </p>
        </div>

        {showScore ? (
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div
              data-testid="nofo-match-pct"
              style={{
                fontFamily: T.serif,
                fontSize: '2.1rem',
                lineHeight: 1,
                fontWeight: 600,
                color,
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: '-0.03em',
              }}
            >
              {score.pct}%
            </div>
            <div
              style={{
                fontSize: '0.68rem',
                color: T.muted,
                marginTop: '0.25rem',
                fontFamily: T.font,
                letterSpacing: '0.03em',
              }}
            >
              of {score.decided} checked
            </div>
          </div>
        ) : null}
      </div>

      {openQuestions.length > 0 ? (
        <div
          style={{
            marginTop: '1.15rem',
            paddingTop: '1rem',
            borderTop: `1px solid ${T.borderSubtle}`,
          }}
        >
          <span
            style={{
              display: 'block',
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: T.muted,
              marginBottom: '0.55rem',
              fontFamily: T.font,
            }}
          >
            Needs a person to decide
          </span>
          <ul
            data-testid="nofo-open-questions"
            style={{
              margin: 0,
              paddingLeft: '1.05rem',
              display: 'grid',
              gap: '0.35rem',
              fontFamily: T.font,
            }}
          >
            {openQuestions.map((question) => (
              <li
                key={question}
                style={{ fontSize: '0.85rem', color: T.ink, lineHeight: 1.5, opacity: 0.85 }}
              >
                {question}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

export default NofoVerdictPanel;
