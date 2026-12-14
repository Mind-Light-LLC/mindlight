import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import TimelineReadinessRail from './TimelineReadinessRail';

vi.mock('./timeline/TimelinePanel', () => ({
  default: () => <div data-testid="timeline-panel">Milestones</div>,
}));

describe('TimelineReadinessRail', () => {
  it('renders the readiness region and discloses the milestone panel', () => {
    render(<TimelineReadinessRail applicationId="app-1" deadline={null} />);
    expect(screen.getByRole('region', { name: 'Timeline and readiness' })).toBeInTheDocument();
    expect(screen.getByText('Timeline and milestones')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-panel')).toBeInTheDocument();
  });

  it('states honestly when no deadline is set', () => {
    render(<TimelineReadinessRail applicationId="app-1" deadline={null} />);
    expect(screen.getByText('No deadline set')).toBeInTheDocument();
  });

  it('shows an overdue readout for a past deadline', () => {
    render(<TimelineReadinessRail applicationId="app-1" deadline="2000-01-01" />);
    expect(screen.getByText(/Overdue by/i)).toBeInTheDocument();
  });
});
