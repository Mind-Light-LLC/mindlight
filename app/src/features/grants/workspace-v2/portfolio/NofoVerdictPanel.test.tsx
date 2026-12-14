/**
 * The panel's job is to stop somebody spending a week on a grant they are
 * disqualified from. These cases pin the three ways it could fail at that.
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import NofoVerdictPanel from './NofoVerdictPanel';
import { scoreNofoMatch } from './nofoMatchScore';

const pass = { status: 'pass' as const };
const fail = { status: 'fail' as const };
const open = { status: 'needs_review' as const };

describe('NofoVerdictPanel', () => {
  it('leads with the blocker even when the percentage is high', () => {
    // 90% and disqualified. The headline has to say so; the number is secondary.
    render(<NofoVerdictPanel score={scoreNofoMatch([...Array(9).fill(pass), fail])} />);
    expect(screen.getByTestId('nofo-verdict-panel')).toHaveAttribute('data-verdict', 'blocked');
    expect(screen.getByText(/rules you out/i)).toBeInTheDocument();
  });

  it('always shows the denominator next to the percentage', () => {
    // "100%" from 2 decidable criteria is a different claim from 100% of 11.
    render(<NofoVerdictPanel score={scoreNofoMatch([pass, pass, open, open, open])} />);
    expect(screen.getByTestId('nofo-match-pct')).toHaveTextContent('100%');
    // The denominator is interpolated, so it lands in its own text node.
    expect(screen.getByTestId('nofo-verdict-panel').textContent).toMatch(/of\s*2\s*checked/i);
  });

  it('shows no score at all when the eligibility run failed', () => {
    // A zero would read as "we checked and you match nothing".
    render(<NofoVerdictPanel score={scoreNofoMatch([])} analysisError="The check timed out." />);
    expect(screen.queryByTestId('nofo-match-pct')).not.toBeInTheDocument();
    expect(screen.getByText(/could not finish the check/i)).toBeInTheDocument();
  });

  it('names the criteria a person still has to decide', () => {
    render(
      <NofoVerdictPanel
        score={scoreNofoMatch([pass, open])}
        openQuestions={['Applicant must operate in Alameda County']}
      />,
    );
    expect(screen.getByText(/Alameda County/)).toBeInTheDocument();
  });
});
