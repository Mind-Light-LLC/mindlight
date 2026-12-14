import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkspaceContextSwitcher from './WorkspaceContextSwitcher';
import type { WorkspaceContextEntry } from '@lib/workspaceContexts';

const personal: WorkspaceContextEntry = {
  id: 'personal-giving',
  kind: 'personal-giving',
  label: 'Personal giving',
  href: '/giving',
  initials: 'PG',
};

const nonprofit: WorkspaceContextEntry = {
  id: 'nonprofit:np-7',
  kind: 'nonprofit',
  label: 'River Cleanup Fund',
  href: '/dashboard/np-7',
  initials: 'RC',
};

describe('WorkspaceContextSwitcher', () => {
  it('renders a static identity block with a single context', () => {
    render(
      <WorkspaceContextSwitcher
        activeContextId="personal-giving"
        contexts={[personal]}
        createOrJoinHref="/create-account"
        onNavigate={vi.fn()}
      />,
    );
    expect(screen.getByText('Personal giving')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens the menu and navigates to another context', () => {
    const onNavigate = vi.fn();
    render(
      <WorkspaceContextSwitcher
        activeContextId="personal-giving"
        contexts={[personal, nonprofit]}
        createOrJoinHref="/create-account"
        onNavigate={onNavigate}
      />,
    );

    const trigger = screen.getByRole('button', {
      name: /switch context, current: personal giving/i,
    });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const menu = screen.getByRole('menu', { name: /workspace contexts/i });
    expect(menu).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: /river cleanup fund/i }));
    expect(onNavigate).toHaveBeenCalledWith('/dashboard/np-7');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('always offers create or join in the menu', () => {
    const onNavigate = vi.fn();
    render(
      <WorkspaceContextSwitcher
        activeContextId="personal-giving"
        contexts={[personal, nonprofit]}
        createOrJoinHref="/create-account"
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /switch context/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /create or join an organization/i }));
    expect(onNavigate).toHaveBeenCalledWith('/create-account');
  });

  it('closes on Escape and returns focus to the trigger', () => {
    render(
      <WorkspaceContextSwitcher
        activeContextId="personal-giving"
        contexts={[personal, nonprofit]}
        createOrJoinHref="/create-account"
        onNavigate={vi.fn()}
      />,
    );

    const trigger = screen.getByRole('button', { name: /switch context/i });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
