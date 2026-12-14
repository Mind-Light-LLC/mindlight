import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SolutionHarveyVisualBody } from './SolutionHarveyVisuals';
import { SOLUTION_WORKFLOW_TABS } from './solutionShowcaseData';

describe('SolutionHarveyVisuals', () => {
  it('renders bespoke Harvey visuals for communities and funders', () => {
    const walletTab = SOLUTION_WORKFLOW_TABS.communities[1];
    render(<SolutionHarveyVisualBody tab={walletTab} />);
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();

    const rfpTab = SOLUTION_WORKFLOW_TABS.funders[0];
    render(<SolutionHarveyVisualBody tab={rfpTab} />);
    expect(screen.getByText('96%')).toBeInTheDocument();
  });
});
