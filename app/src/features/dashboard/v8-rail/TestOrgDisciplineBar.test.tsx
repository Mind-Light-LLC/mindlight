import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { WorkspaceProvider } from '@contexts/WorkspaceContext';
import { TestOrgDisciplineBar } from './TestOrgDisciplineBar';

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-test', email: 'dishant@mindlight.studio' } }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({
    profile: {
      id: 'u-test',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'mind-light-test-nonprofit',
      capabilities: [],
    },
  }),
}));

vi.mock('@hooks/useCheckoutReturn', () => ({
  useCheckoutReturn: () => ({ status: 'idle' }),
}));

vi.mock('@hooks/useMlScene', () => ({
  useMlScene: () => 'morning',
}));

function PrincipalProbe() {
  const sp = useStakeholderPrincipal();
  return (
    <div>
      <span data-testid="probe-kind">{sp.principalKind ?? 'default-charity'}</span>
      <span data-testid="probe-name">{sp.activePrincipal?.displayName ?? 'none'}</span>
    </div>
  );
}

function Harness({ nonprofitId }: { nonprofitId: string }) {
  const [tab, setTab] = useState('grants');
  const [philOpened, setPhilOpened] = useState(0);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider
        nonprofit={{ id: nonprofitId, name: 'Mind Light Test Nonprofit', country: 'US' }}
        activeDashboardTab={tab}
        setActiveDashboardTab={setTab}
      >
        <TestOrgDisciplineBar
          activeTab={tab}
          nonprofitId={nonprofitId}
          onOpenPhil={() => setPhilOpened((n) => n + 1)}
        />
        <div data-testid="outside-area">Outside</div>
        <span data-testid="probe-tab">{tab}</span>
        <span data-testid="probe-phil-open">{philOpened}</span>
        <PrincipalProbe />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}

function selectDisciplineFromDropdown(kind: string) {
  fireEvent.click(screen.getByTestId('test-org-discipline-trigger'));
  fireEvent.click(screen.getByTestId(`test-org-discipline-option-${kind}`));
}

describe('TestOrgDisciplineBar', () => {
  it('renders nothing for customer nonprofits outside Ring 0 test orgs', () => {
    render(<Harness nonprofitId="customer-food-bank-oakland" />);
    expect(screen.queryByTestId('test-org-discipline-bar')).toBeNull();
  });

  it('renders a compact dropdown trigger and switches across all 6 disciplines', () => {
    render(<Harness nonprofitId="mind-light-test-nonprofit" />);

    expect(screen.getByTestId('test-org-discipline-bar')).toBeTruthy();
    const trigger = screen.getByTestId('test-org-discipline-trigger');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('test-org-discipline-active-label').textContent).toBe('Charities');
    expect(
      screen.getByTestId('test-org-discipline-active-icon').querySelector('svg'),
    ).not.toBeNull();
    expect(screen.queryByTestId('test-org-discipline-menu')).toBeNull();
    expect(screen.getByTestId('test-org-agent-role-badge').textContent).toBe('Phil: Nonprofit ED');
    expect(screen.getByTestId('probe-kind').textContent).toBe('default-charity');

    selectDisciplineFromDropdown('board');
    expect(screen.queryByTestId('test-org-discipline-menu')).toBeNull();
    expect(screen.getByTestId('test-org-discipline-active-label').textContent).toBe('Board');
    expect(screen.getByTestId('probe-kind').textContent).toBe('board');
    expect(screen.getByTestId('probe-name').textContent).toBe('Mind Light Fiduciary Board');
    expect(screen.getByTestId('probe-tab').textContent).toBe('home');
    expect(screen.getByTestId('test-org-agent-role-badge').textContent).toBe(
      'Phil: Board Fiduciary',
    );

    selectDisciplineFromDropdown('foundation');
    expect(screen.getByTestId('probe-kind').textContent).toBe('foundation');
    expect(screen.getByTestId('test-org-agent-role-badge').textContent).toBe(
      'Phil: Foundation Officer',
    );

    selectDisciplineFromDropdown('corporate');
    expect(screen.getByTestId('probe-kind').textContent).toBe('corporate');
    expect(screen.getByTestId('test-org-agent-role-badge').textContent).toBe('Phil: Corporate CSR');

    selectDisciplineFromDropdown('donor');
    expect(screen.getByTestId('probe-kind').textContent).toBe('donor');
    expect(screen.getByTestId('test-org-agent-role-badge').textContent).toBe(
      'Phil: Personal Supporter',
    );

    selectDisciplineFromDropdown('beneficiary');
    expect(screen.getByTestId('probe-kind').textContent).toBe('beneficiary');
    expect(screen.getByTestId('test-org-agent-role-badge').textContent).toBe(
      'Phil: Mind Light Pass',
    );

    fireEvent.click(screen.getByTestId('test-org-open-phil-btn'));
    expect(screen.getByTestId('probe-phil-open').textContent).toBe('1');
  });

  it('closes the dropdown on Escape and click-outside and supports keyboard navigation', () => {
    render(<Harness nonprofitId="mind-light-test-nonprofit" />);

    const trigger = screen.getByTestId('test-org-discipline-trigger');
    fireEvent.click(trigger);

    const menu = screen.getByTestId('test-org-discipline-menu');
    expect(menu).toHaveAttribute('role', 'listbox');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('test-org-discipline-option-nonprofit')).toHaveAttribute(
      'aria-selected',
      'true',
    );

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByTestId('test-org-discipline-option-nonprofit'));

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('test-org-discipline-menu')).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    expect(screen.getByTestId('test-org-discipline-menu')).toBeTruthy();

    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(screen.queryByTestId('test-org-discipline-menu')).toBeNull();
  });

  it('toggles Charity Action Cards mode and Populated vs Day-Zero sample mode', () => {
    render(<Harness nonprofitId="mind-light-test-nonprofit" />);

    const charityToggle = screen.getByTestId('test-org-charity-mode-toggle');
    expect(charityToggle.textContent).toContain('Full Charity Tabs');
    fireEvent.click(charityToggle);
    expect(charityToggle.textContent).toContain('Action Cards');
    expect(screen.getByTestId('probe-kind').textContent).toBe('nonprofit');

    const sampleToggle = screen.getByTestId('test-org-sample-data-toggle');
    expect(sampleToggle.textContent).toContain('Populated');
    fireEvent.click(sampleToggle);
    expect(sampleToggle.textContent).toContain('Day-Zero');
  });
});
