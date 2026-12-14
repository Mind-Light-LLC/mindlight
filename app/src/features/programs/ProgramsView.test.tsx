import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const workspaceState = vi.hoisted(() => ({
  nonprofit: { id: 'np-1', name: 'Test Org' } as { id: string; name?: string } | null,
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: workspaceState.nonprofit,
    refresh: vi.fn(),
  }),
}));

vi.mock('./grid/ProgramsCardPage', () => ({
  default: ({ routeTabId }: { routeTabId: string | null }) => (
    <div data-testid="programs-card-page">{routeTabId ?? ''}</div>
  ),
}));

import ProgramsView from './ProgramsView';

afterEach(() => {
  vi.clearAllMocks();
  workspaceState.nonprofit = { id: 'np-1', name: 'Test Org' };
});

describe('ProgramsView', () => {
  it('renders ProgramsCardPage unconditionally and forwards routeTabId', async () => {
    render(<ProgramsView routeTabId="programs:enrolled" />);
    expect(await screen.findByTestId('programs-card-page')).toHaveTextContent('programs:enrolled');
  });

  it('renders ProgramsCardPage with empty routeTabId by default', async () => {
    render(<ProgramsView />);
    expect(await screen.findByTestId('programs-card-page')).toHaveTextContent('');
  });

  it('shows a loading status while the workspace id is unresolved', () => {
    workspaceState.nonprofit = { id: 'unclaimed-user-dashboard' };
    render(<ProgramsView routeTabId="programs:enrolled" />);
    expect(screen.getByRole('status', { name: 'Loading Programs' })).toBeInTheDocument();
    expect(screen.queryByTestId('programs-card-page')).toBeNull();
  });
});
