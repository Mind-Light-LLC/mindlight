import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import GivingWorkspaceLayout from './GivingWorkspaceLayout';
import type { WorkspaceContextEntry } from '@lib/workspaceContexts';

const contexts: WorkspaceContextEntry[] = [
  {
    id: 'personal-giving',
    kind: 'personal-giving',
    label: 'Personal giving',
    href: '/giving',
    initials: 'PG',
  },
];

const renderLayout = (initialPath: string) =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          element={
            <GivingWorkspaceLayout
              activeContextId="personal-giving"
              contexts={contexts}
              createOrJoinHref="/create-account"
              onNavigate={vi.fn()}
            />
          }
        >
          <Route path="/giving" element={<div>home outlet</div>} />
          <Route path="/giving/donations" element={<div>donations outlet</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe('GivingWorkspaceLayout', () => {
  it('renders all six tab links with accessible names', () => {
    renderLayout('/giving');
    const nav = screen.getByRole('navigation', { name: /giving workspace/i });
    expect(nav).toBeInTheDocument();
    for (const label of [
      'Home',
      'Donations',
      'Impact',
      'Saved',
      'Volunteering',
      'Payment methods',
    ]) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }
  });

  it('marks the active tab with aria-current and renders the outlet', () => {
    renderLayout('/giving/donations');
    expect(screen.getByText('donations outlet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Donations' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('mounts the context switcher with the active context', () => {
    renderLayout('/giving');
    expect(screen.getByText('Personal giving')).toBeInTheDocument();
  });

  it('home link is exact so sub-pages do not double-mark', () => {
    renderLayout('/giving');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });
});
