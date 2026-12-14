import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@contexts/ThemeContext';

vi.mock('@features/dashboard', () => ({
  V8SceneRail: ({ activeTab, orgName }: { activeTab: string; orgName?: string | null }) => (
    <nav data-testid="v8-scene-rail" data-active-tab={activeTab}>
      {orgName}
    </nav>
  ),
}));

import StakeholderWorkspacesPreviewPage from './StakeholderWorkspacesPreviewPage';

afterEach(() => {
  cleanup();
});

describe('StakeholderWorkspacesPreviewPage', () => {
  it('mounts the production V8 shell in morning mode and switches across all 5 workspaces', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    window.history.replaceState({}, '', '/__previews/stakeholder-workspaces?kind=foundation');
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/__previews/stakeholder-workspaces?kind=foundation']}>
            <StakeholderWorkspacesPreviewPage />
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    const root = screen.getByTestId('stakeholder-workspaces-preview');
    expect(root).toHaveAttribute('data-ml-scene', 'morning');
    expect(root).toHaveAttribute('data-v8-shell', 'true');
    expect(root).toHaveAttribute('data-stakeholder-kind', 'foundation');

    const rail = await screen.findByTestId('v8-scene-rail');
    expect(rail).toHaveAttribute('data-active-tab', 'home');

    act(() => {
      window.__mlSetStakeholderPreview?.({ kind: 'corporate', room: 'giving' });
    });
    expect(root).toHaveAttribute('data-stakeholder-kind', 'corporate');
    expect(screen.getByTestId('v8-scene-rail')).toHaveAttribute('data-active-tab', 'giving');

    act(() => {
      window.__mlSetStakeholderPreview?.({ kind: 'donor', room: 'home' });
    });
    expect(root).toHaveAttribute('data-stakeholder-kind', 'donor');

    act(() => {
      window.__mlSetStakeholderPreview?.({ kind: 'beneficiary', room: 'home' });
    });
    expect(root).toHaveAttribute('data-stakeholder-kind', 'beneficiary');

    act(() => {
      window.__mlSetStakeholderPreview?.({ kind: 'nonprofit', room: 'financials' });
    });
    expect(root).toHaveAttribute('data-stakeholder-kind', 'nonprofit');
    expect(screen.getByTestId('v8-scene-rail')).toHaveAttribute('data-active-tab', 'finances');

    unmount();
    queryClient.clear();
  });
});
