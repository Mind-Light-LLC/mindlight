import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import RuledOutList from './RuledOutList';
import { readRuledOutRows } from './ruledOutModel';

const rows = readRuledOutRows([
  {
    opportunity_url: 'https://weingartfnd.org/arts',
    title: 'Neighborhood Arts Partnership Fund',
    funder_name: 'Weingart Foundation',
    reason: 'invitation-only',
    sentence: 'Weingart Foundation accepts no unsolicited applications.',
  },
  {
    opportunity_url: 'https://broadband.gov/rural',
    title: 'Rural Broadband Adoption Program',
    funder_name: 'NTIA',
    reason: 'applicant-type-mismatch',
    sentence: 'Only school districts and municipalities may apply as lead.',
  },
]);

describe('RuledOutList', () => {
  it('renders nothing when there is nothing to explain', () => {
    const { container } = render(<RuledOutList rows={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows each exclusion with its disqualifying sentence', () => {
    render(<RuledOutList rows={rows} />);
    expect(screen.getByTestId('ruled-out-list')).toBeInTheDocument();
    expect(
      screen.getByText('Weingart Foundation accepts no unsolicited applications.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Only school districts and municipalities may apply as lead.'),
    ).toBeInTheDocument();
  });

  it('labels the reason in plain language, not the enum', () => {
    render(<RuledOutList rows={rows} />);
    expect(screen.getByText('Invitation only')).toBeInTheDocument();
    expect(screen.getByText('Wrong lead applicant')).toBeInTheDocument();
    expect(screen.queryByText('applicant-type-mismatch')).not.toBeInTheDocument();
  });

  it('offers the correction on every row, since this is the only false-negative channel', () => {
    render(<RuledOutList rows={rows} onCorrect={vi.fn()} />);
    expect(screen.getAllByText('We are eligible')).toHaveLength(2);
  });

  it('raises the corrected row to the caller', () => {
    const onCorrect = vi.fn();
    render(<RuledOutList rows={rows} onCorrect={onCorrect} />);
    fireEvent.click(screen.getByTestId('ruled-out-correct-invitation-only'));
    expect(onCorrect).toHaveBeenCalledTimes(1);
    expect(onCorrect.mock.calls[0][0].opportunityUrl).toBe('https://weingartfnd.org/arts');
  });

  it('shows no correction affordance when the caller supplies no handler', () => {
    render(<RuledOutList rows={rows} />);
    expect(screen.queryByText('We are eligible')).not.toBeInTheDocument();
  });

  it('acknowledges a correction and does not let it be sent twice', () => {
    const onCorrect = vi.fn();
    render(
      <RuledOutList
        rows={rows}
        onCorrect={onCorrect}
        correctedUrls={new Set(['https://weingartfnd.org/arts'])}
      />,
    );
    const button = screen.getByTestId('ruled-out-correct-invitation-only');
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Thanks, we will re-check');
    fireEvent.click(button);
    expect(onCorrect).not.toHaveBeenCalled();
  });

  it('disables only the row whose correction is in flight', () => {
    render(
      <RuledOutList rows={rows} onCorrect={vi.fn()} pendingUrl="https://weingartfnd.org/arts" />,
    );
    expect(screen.getByTestId('ruled-out-correct-invitation-only')).toBeDisabled();
    expect(screen.getByTestId('ruled-out-correct-applicant-type-mismatch')).not.toBeDisabled();
  });

  it('says so when more were excluded than are listed, rather than implying the list is all', () => {
    render(<RuledOutList rows={rows} totalCount={6} />);
    expect(screen.getByTestId('ruled-out-count')).toHaveTextContent('6');
    expect(screen.getByTestId('ruled-out-hidden')).toHaveTextContent(
      '4 more were ruled out and are not listed here.',
    );
  });

  it('does not claim hidden rows when the list is complete', () => {
    render(<RuledOutList rows={rows} totalCount={2} />);
    expect(screen.queryByTestId('ruled-out-hidden')).not.toBeInTheDocument();
  });

  it('keeps a valid border in BOTH states', () => {
    // Regression: the alpha suffix was appended after a ternary, so the corrected
    // branch produced `var(--token, rgba(...))44`, which is invalid CSS and drops
    // the border with no error anywhere.
    const { rerender } = render(<RuledOutList rows={rows} onCorrect={vi.fn()} />);
    const notCorrected = screen.getByTestId('ruled-out-correct-invitation-only');
    expect(notCorrected.style.border).not.toMatch(/\)\d/);
    expect(notCorrected.style.border.length).toBeGreaterThan(0);

    rerender(
      <RuledOutList
        rows={rows}
        onCorrect={vi.fn()}
        correctedUrls={new Set(['https://weingartfnd.org/arts'])}
      />,
    );
    const isCorrected = screen.getByTestId('ruled-out-correct-invitation-only');
    expect(isCorrected.style.border).not.toMatch(/\)\d/);
    expect(isCorrected.style.border.length).toBeGreaterThan(0);
  });

  it('renders a drifted reason without losing its sentence', () => {
    const drifted = readRuledOutRows([
      {
        opportunity_url: 'https://x.org/a',
        title: 'Something New',
        reason: 'a-reason-shipped-later',
        sentence: 'The notice restricts applicants in a way we have not modelled.',
      },
    ]);
    render(<RuledOutList rows={drifted} />);
    expect(screen.getByText('Ruled out')).toBeInTheDocument();
    expect(
      screen.getByText('The notice restricts applicants in a way we have not modelled.'),
    ).toBeInTheDocument();
  });
});
