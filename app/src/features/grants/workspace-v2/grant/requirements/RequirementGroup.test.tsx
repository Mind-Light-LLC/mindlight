import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ExtractedRequirement } from '@api';
import { RequirementGroup } from './RequirementGroup';

/**
 * RequirementGroup renders a labelled group of rows, omits itself entirely when the
 * group has no rows (so an absent kind shows no empty header), shows the value beside
 * the label, and cites a row only when it carries a citation.
 */

function row(overrides: Partial<ExtractedRequirement> = {}): ExtractedRequirement {
  return {
    id: 'r1',
    applicationId: 'app1',
    kind: 'deadline',
    label: 'Application deadline',
    value: '2026-08-01',
    citation: null,
    confidence: null,
    source: 'nofo-parser',
    modelVersion: null,
    orderIndex: 0,
    createdAt: '2026-07-01T00:00:00Z',
    ...overrides,
  };
}

describe('RequirementGroup', () => {
  it('renders nothing when there are no rows', () => {
    const { container } = render(<RequirementGroup title="Timeline and funding" rows={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the heading, label, and value', () => {
    render(<RequirementGroup title="Timeline and funding" rows={[row()]} />);
    expect(screen.getByRole('heading', { name: 'Timeline and funding' })).toBeInTheDocument();
    expect(screen.getByText('Application deadline')).toBeInTheDocument();
    expect(screen.getByText('2026-08-01')).toBeInTheDocument();
  });

  it('cites a row only when it has a citation', () => {
    render(
      <RequirementGroup
        title="Eligibility"
        rows={[
          row({
            id: 'r1',
            kind: 'eligibility',
            label: 'Cited',
            value: null,
            citation: { docId: '', page: 'p1', snippet: 'Passage.' },
          }),
          row({ id: 'r2', kind: 'eligibility', label: 'Uncited', value: null }),
        ]}
      />,
    );
    expect(screen.getAllByTestId('citation-chip')).toHaveLength(1);
  });
});
