import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  nonprofitId: 'org-1',
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: state.nonprofitId, name: 'Test Org' },
  }),
}));

vi.mock('./grid/TeamCardPage', () => ({
  default: ({ routeTabId }: { routeTabId?: string | null }) => (
    <div data-testid="team-card-page-stub">route:{String(routeTabId ?? 'none')}</div>
  ),
}));

import TeamView from './TeamView';

describe('TeamView V8 cutover', () => {
  it('renders the unclaimed-dashboard loading guard while workspace data initializes', () => {
    state.nonprofitId = 'unclaimed-user-dashboard';
    render(<TeamView routeTabId="team:board" />);
    expect(screen.getByRole('status', { name: 'Loading Team cards' })).toBeInTheDocument();
    expect(screen.queryByTestId('team-card-page-stub')).toBeNull();
  });

  it('delegates directly to TeamCardPage and forwards routeTabId', () => {
    state.nonprofitId = 'org-1';
    render(<TeamView routeTabId="team:vol-people" />);
    expect(screen.getByTestId('team-card-page-stub')).toHaveTextContent('route:team:vol-people');
  });
});
