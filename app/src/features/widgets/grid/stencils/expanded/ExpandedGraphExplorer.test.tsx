import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ExpandedGraphExplorer } from './ExpandedGraphExplorer';
import { expandedFixtures } from './expandedStencilFixtures';
import { pyramidTiers } from './expandedChartFixtures';

describe('ExpandedGraphExplorer', () => {
  it('renders graph variants, callout and metrics cleanly', () => {
    const base = expandedFixtures(false)['graph-explorer'];
    const { rerender } = render(<ExpandedGraphExplorer model={base} />);
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    expect(screen.getByTestId('v8-gantt')).toBeInTheDocument();

    rerender(
      <ExpandedGraphExplorer
        model={{ ...base, graph: { kind: 'pyramid', tiers: pyramidTiers(false) } }}
      />,
    );
    expect(screen.getByTestId('v8-pyramid')).toBeInTheDocument();

    rerender(
      <ExpandedGraphExplorer
        model={{
          ...base,
          graph: {
            kind: 'area',
            points: [10, 20, 30],
            axis: ['Jan', 'Feb', 'Mar'],
            runwayMonths: 6,
          },
        }}
      />,
    );
    expect(screen.getByText('Months of runway')).toBeInTheDocument();
  });
});
