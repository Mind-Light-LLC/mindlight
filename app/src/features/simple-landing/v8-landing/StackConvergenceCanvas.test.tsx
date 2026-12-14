import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StackConvergenceCanvas } from './StackConvergenceCanvas';

describe('StackConvergenceCanvas', () => {
  it('renders the continuous org ticker and floating task summaries for Local Food Bank', () => {
    render(<StackConvergenceCanvas />);

    expect(screen.getByTestId('integrations-comparison-panel')).toBeInTheDocument();
    expect(screen.getAllByText('Local Food Bank').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Community Foundation').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Saturday meal routes')).toBeInTheDocument();
    expect(screen.getByText('Donor thank-yous')).toBeInTheDocument();
  });
});
