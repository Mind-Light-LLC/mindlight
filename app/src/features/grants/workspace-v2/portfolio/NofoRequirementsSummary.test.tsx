import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

import NofoRequirementsSummary from './NofoRequirementsSummary';
import type { NofoEligibilitySnapshot } from '../../types/intake';

/**
 * These assert the content that MOVED here when the duplicate verdict modal was
 * deleted. Collapsing two windows into one is only safe if the facts the second
 * one carried are still on screen, so the deadlines / documents / criteria cases
 * below are the proof that nothing was thrown away with the window.
 */

function snapshot(overrides: Partial<NofoEligibilitySnapshot> = {}): NofoEligibilitySnapshot {
  return { isEligible: true, warnings: [], ...overrides };
}

describe('NofoRequirementsSummary', () => {
  it('renders nothing without an analysis', () => {
    const { container } = render(<NofoRequirementsSummary analysis={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the extractor produced none of the three groups', () => {
    // Three empty headings would imply the notice stated no requirements, which
    // is a different claim from "we did not extract any".
    const { container } = render(<NofoRequirementsSummary analysis={snapshot()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows deadlines, required documents, and stated eligibility', () => {
    render(
      <NofoRequirementsSummary
        analysis={snapshot({
          deadlines: ['Applications due 08/06/2026'],
          required_documents: ['SF-424', 'Audited financials'],
          eligibility_criteria: ['501(c)(3) in good standing'],
        })}
      />,
    );

    expect(screen.getByTestId('nofo-summary-deadlines')).toBeInTheDocument();
    expect(screen.getByText('Applications due 08/06/2026')).toBeInTheDocument();
    expect(screen.getByText('SF-424')).toBeInTheDocument();
    expect(screen.getByText('Audited financials')).toBeInTheDocument();
    expect(screen.getByText('501(c)(3) in good standing')).toBeInTheDocument();
  });

  it('omits a group the extractor produced nothing for', () => {
    render(<NofoRequirementsSummary analysis={snapshot({ deadlines: ['Due 08/06/2026'] })} />);

    expect(screen.getByTestId('nofo-summary-deadlines')).toBeInTheDocument();
    expect(screen.queryByTestId('nofo-summary-documents')).not.toBeInTheDocument();
    expect(screen.queryByTestId('nofo-summary-criteria')).not.toBeInTheDocument();
  });

  it('caps each group and says how many more there are', () => {
    render(
      <NofoRequirementsSummary
        analysis={snapshot({ required_documents: ['A', 'B', 'C', 'D', 'E'] })}
        limit={3}
      />,
    );

    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.queryByText('D')).not.toBeInTheDocument();
    expect(screen.getByText('and 2 more, tracked in Requirements.')).toBeInTheDocument();
  });

  it('de-duplicates and drops blanks rather than rendering them', () => {
    // The extractor repeats itself across chunk windows, so the same document
    // arriving twice is normal input, not a bug upstream.
    render(
      <NofoRequirementsSummary
        analysis={snapshot({ required_documents: ['SF-424', 'SF-424', '  ', 'Budget'] })}
      />,
    );

    expect(screen.getAllByText('SF-424')).toHaveLength(1);
    expect(screen.getByText('Budget')).toBeInTheDocument();
    expect(screen.queryByText('and 1 more, tracked in Requirements.')).not.toBeInTheDocument();
  });
});
