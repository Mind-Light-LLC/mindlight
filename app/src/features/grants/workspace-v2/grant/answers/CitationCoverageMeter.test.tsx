import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import CitationCoverageMeter from './CitationCoverageMeter';
import type { CitationCoverage } from './citationCoverageModel';

/**
 * The Sources card says, in plain words, which answers rest on a record: an
 * honest nothing-answered state (no progress drawn), an answered-but-none-backed
 * state with distinct copy, and a "not backed yet" list only when there are such
 * answers, naming them by TITLE and never by key. Guidance only, never a block.
 */

function coverage(overrides: Partial<CitationCoverage> = {}): CitationCoverage {
  return {
    perQuestion: [],
    answeredCount: 0,
    citedAnsweredCount: 0,
    totalCount: 0,
    coveragePercent: 0,
    uncitedAnsweredIds: [],
    ...overrides,
  };
}

describe('CitationCoverageMeter', () => {
  it('says how many answers are backed, with no percentage and no bar', () => {
    render(
      <CitationCoverageMeter
        coverage={coverage({
          answeredCount: 2,
          citedAnsweredCount: 1,
          totalCount: 3,
          coveragePercent: 50,
          uncitedAnsweredIds: ['b'],
        })}
      />,
    );
    expect(screen.getByText('1 of 2 answers backed by a record.')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });

  it('renders an honest nothing-answered state', () => {
    render(<CitationCoverageMeter coverage={coverage()} />);
    expect(screen.getByText(/Nothing to back yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/backed by a record\./i)).not.toBeInTheDocument();
  });

  it('distinguishes answered-but-none-backed from nothing-answered', () => {
    render(
      <CitationCoverageMeter
        coverage={coverage({
          answeredCount: 2,
          citedAnsweredCount: 0,
          totalCount: 2,
          coveragePercent: 0,
          uncitedAnsweredIds: ['a', 'b'],
        })}
      />,
    );
    expect(screen.getByText('2 answered, none backed by a record yet.')).toBeInTheDocument();
    expect(screen.queryByText(/Nothing to back yet/i)).not.toBeInTheDocument();
  });

  it('names answers not yet backed by their title, never their key', () => {
    // The regression this pins: the list printed the answer KEY, so a director
    // read `q_need` on their own grant.
    render(
      <CitationCoverageMeter
        coverage={coverage({
          answeredCount: 1,
          citedAnsweredCount: 0,
          totalCount: 1,
          coveragePercent: 0,
          uncitedAnsweredIds: ['q_need'],
        })}
        titles={new Map([['q_need', 'Statement of need']])}
      />,
    );
    const list = screen.getByLabelText('Answers not yet backed by a record');
    expect(list).toHaveTextContent('Statement of need');
    expect(list).not.toHaveTextContent('q_need');
  });

  it('omits the list when every answer is backed', () => {
    render(
      <CitationCoverageMeter
        coverage={coverage({
          answeredCount: 2,
          citedAnsweredCount: 2,
          totalCount: 2,
          coveragePercent: 100,
          uncitedAnsweredIds: [],
        })}
      />,
    );
    expect(screen.getByText('All 2 answers are backed by a record.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Answers not yet backed by a record')).not.toBeInTheDocument();
  });

  it('speaks to the writer, not to a reviewer of the product', () => {
    render(<CitationCoverageMeter coverage={coverage()} />);
    expect(screen.getByRole('heading', { name: 'Sources' })).toBeInTheDocument();
    expect(screen.queryByText(/advisory|coverage/i)).not.toBeInTheDocument();
  });
});
