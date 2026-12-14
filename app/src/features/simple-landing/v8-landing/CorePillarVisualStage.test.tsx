import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CorePillarVisualStage } from './CorePillarVisualStage';

describe('CorePillarVisualStage', () => {
  it('renders each of the 4 core pillar visual scenes', () => {
    const { rerender } = render(<CorePillarVisualStage activeId="governance" />);
    expect(screen.getByTestId('pillar-visual-governance')).toBeInTheDocument();

    rerender(<CorePillarVisualStage activeId="security" />);
    expect(screen.getByTestId('pillar-visual-security')).toBeInTheDocument();

    rerender(<CorePillarVisualStage activeId="auditability" />);
    expect(screen.getByTestId('pillar-visual-auditability')).toBeInTheDocument();

    rerender(<CorePillarVisualStage activeId="benefits" />);
    expect(screen.getByTestId('pillar-visual-benefits')).toBeInTheDocument();
  });
});
