import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StackComparisonMiniVisual } from './StackComparisonMiniVisual';

describe('StackComparisonMiniVisual', () => {
  it('renders mini visuals for all 4 workflow comparison categories', () => {
    const { rerender } = render(<StackComparisonMiniVisual id="donors" />);
    expect(screen.getByText('Goal planning')).toBeInTheDocument();
    expect(screen.getByText('Donor restrictions')).toBeInTheDocument();

    rerender(<StackComparisonMiniVisual id="grants" />);
    expect(screen.getByText('Cited memory')).toBeInTheDocument();

    rerender(<StackComparisonMiniVisual id="finances" />);
    expect(screen.getByText('Live ledger & runway')).toBeInTheDocument();

    rerender(<StackComparisonMiniVisual id="community" />);
    expect(screen.getByText('Apple Wallet Pass')).toBeInTheDocument();
  });
});
