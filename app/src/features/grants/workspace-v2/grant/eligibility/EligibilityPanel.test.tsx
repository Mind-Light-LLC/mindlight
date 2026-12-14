import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import EligibilityPanel from './EligibilityPanel';

/**
 * The panel is a trust surface: it must render the verdict and every criterion
 * transparently (no black box), show an honest empty state when there is no
 * trail, render "unknown" as first-class, and never invent a citation. It must
 * also be independent of tier/billing/partnership state (score integrity).
 */

const MIXED_TRAIL = {
  version: 1,
  verdict: 'likely_eligible',
  analyzed_at: '2026-07-02T00:00:00.000Z',
  source: { parser: 'nofo-parser', parser_version: '1', ref: 'guideline_text' },
  criteria: [
    {
      label: '501(c)(3) status required',
      status: 'pass',
      reason: 'Applicant is a registered 501(c)(3).',
      citation: {
        kind: 'nofo',
        ref_id: 'p3-eligibility',
        snippet: 'Eligible applicants are 501(c)(3) organizations.',
      },
    },
    {
      label: 'Must operate in California',
      status: 'blocker',
      reason: 'Org is based in Nevada.',
      citation: null,
    },
    {
      label: 'Minimum operating history',
      status: 'unknown',
      reason: 'Operating history not stated in the profile.',
      citation: null,
    },
  ],
};

describe('EligibilityPanel', () => {
  it('renders the verdict header and one row per criterion with its status', () => {
    render(<EligibilityPanel trail={MIXED_TRAIL} />);

    expect(screen.getByTestId('eligibility-verdict')).toHaveTextContent('Likely eligible');

    const rows = screen.getAllByTestId('eligibility-criterion');
    expect(rows).toHaveLength(3);

    const pills = screen.getAllByTestId('eligibility-status-pill');
    expect(pills.map((p) => p.getAttribute('data-status'))).toEqual(['pass', 'blocker', 'unknown']);

    expect(screen.getByText('501(c)(3) status required')).toBeInTheDocument();
    expect(screen.getByText('Applicant is a registered 501(c)(3).')).toBeInTheDocument();
  });

  it('renders a CitationChip for a cited criterion and none for an un-cited one', () => {
    render(<EligibilityPanel trail={MIXED_TRAIL} />);
    const chips = screen.getAllByTestId('citation-chip');
    // Only the first (cited) criterion has a chip; the two null-citation rows have none.
    expect(chips).toHaveLength(1);
    expect(chips[0]).toHaveAttribute('title', 'Eligible applicants are 501(c)(3) organizations.');
  });

  it('renders "unknown" as a first-class verdict state', () => {
    render(<EligibilityPanel trail={{ verdict: 'unknown', criteria: [] }} />);
    expect(screen.getByTestId('eligibility-verdict')).toHaveTextContent('Unknown');
  });

  it('shows an honest empty state when the trail is null', () => {
    render(<EligibilityPanel trail={null} />);
    expect(screen.getByTestId('eligibility-empty')).toHaveTextContent(/no eligibility analysis/i);
    expect(screen.queryByTestId('eligibility-verdict')).not.toBeInTheDocument();
  });

  it('shows a no-criteria note when the trail has an empty criteria array', () => {
    render(<EligibilityPanel trail={{ verdict: 'ineligible', criteria: [] }} />);
    expect(screen.getByTestId('eligibility-verdict')).toHaveTextContent('Not eligible');
    expect(screen.getByTestId('eligibility-no-criteria')).toBeInTheDocument();
  });

  it('renders decisions with a method badge, status pill, and citation when present', () => {
    render(
      <EligibilityPanel
        trail={MIXED_TRAIL}
        decisions={[
          {
            id: 'd1',
            applicationId: 'app1',
            criterionLabel: '501(c)(3) status required',
            status: 'pass',
            method: 'deterministic',
            reason: 'Registered 501(c)(3).',
            citation: { kind: 'nofo', refId: 'p3', snippet: 'Eligible applicants are 501(c)(3).' },
            fieldRefs: ['irs_subsection'],
            orderIndex: 0,
            createdAt: '',
          },
          {
            id: 'd2',
            applicationId: 'app1',
            criterionLabel: 'Operating budget under $2M',
            status: 'needs_review',
            method: 'model',
            reason: 'The model could not resolve this criterion.',
            citation: null,
            fieldRefs: [],
            orderIndex: 1,
            createdAt: '',
          },
        ]}
        missingData={[
          {
            criterionLabel: 'Operating budget under $2M',
            question: 'What is the annual revenue?',
            fieldLabels: ['Annual revenue'],
          },
        ]}
      />,
    );
    const rows = screen.getAllByTestId('eligibility-decision');
    expect(rows).toHaveLength(2);
    const badges = screen.getAllByTestId('eligibility-method-badge');
    expect(badges.map((b) => b.getAttribute('data-method'))).toEqual(['deterministic', 'model']);
    // The trail criterion rows are replaced by decisions when decisions exist.
    expect(screen.queryAllByTestId('eligibility-criterion')).toHaveLength(0);
    // Only the cited decision renders a chip.
    expect(screen.getAllByTestId('citation-chip')).toHaveLength(1);
    // Missing-data section renders the needs_review entry.
    expect(screen.getByTestId('missing-data-questions')).toBeInTheDocument();
    expect(screen.getByText('What is the annual revenue?')).toBeInTheDocument();
  });

  it('keeps the honest empty state when there is no trail even with no decisions', () => {
    render(<EligibilityPanel trail={null} decisions={[]} missingData={[]} />);
    expect(screen.getByTestId('eligibility-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('eligibility-decision')).not.toBeInTheDocument();
  });

  it('renders identically regardless of any tier/billing prop (score integrity)', () => {
    // The panel takes only `trail`; passing spurious billing/tier props must not
    // change what it renders. Since the prop type forbids them, we assert output
    // parity between a plain render and one with extra unknown props spread in.
    const { container: plain } = render(<EligibilityPanel trail={MIXED_TRAIL} />);
    const extraProps = { tier: 'plus', isPaid: true, partnership: 'gold' } as unknown as {
      trail: unknown;
    };
    const { container: withBilling } = render(
      <EligibilityPanel {...extraProps} trail={MIXED_TRAIL} />,
    );
    expect(withBilling.innerHTML).toBe(plain.innerHTML);
  });
});
