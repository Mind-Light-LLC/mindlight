import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { SettingsNav } from './SettingsNav';
import { SETTINGS_NAV_GROUPS } from './settingsNavModel';
import { withWorkspaceStoreNav } from './workspaceStoreNav';
import {
  SETTINGS_NAV_COLLAPSED_KEY,
  useSettingsNavCollapsed,
} from '../hooks/useSettingsNavCollapsed';

describe('SettingsNav collapse', () => {
  afterEach(cleanup);

  it('shows section labels and item text when expanded', () => {
    render(<SettingsNav activePanel="phil-ai" canManage onNavigate={vi.fn()} />);
    expect(screen.getByText('Workspace')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Phil' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Organization' })).toBeTruthy();
  });

  it('hides section labels and labels items via aria-label when collapsed', () => {
    render(
      <SettingsNav
        activePanel="phil-ai"
        canManage
        onNavigate={vi.fn()}
        collapsed
        onToggleCollapsed={vi.fn()}
      />,
    );
    expect(screen.queryByText('Workspace')).toBeNull();
    const phil = screen.getByRole('button', { name: 'Phil' });
    expect(phil.getAttribute('title')).toBe('Phil');
  });

  it('renders the toggle with aria-expanded reflecting the state and fires onToggle', () => {
    const onToggle = vi.fn();
    render(
      <SettingsNav
        activePanel="phil-ai"
        canManage
        onNavigate={vi.fn()}
        collapsed={false}
        onToggleCollapsed={onToggle}
      />,
    );
    const toggle = screen.getByRole('button', { name: /collapse navigation/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('renders custom nav groups with admin-only lock and collapsed tooltip for Workspace Store', () => {
    const groups = withWorkspaceStoreNav(SETTINGS_NAV_GROUPS, true);
    const onNavigate = vi.fn();
    const { rerender } = render(
      <SettingsNav
        activePanel="phil-ai"
        canManage={false}
        onNavigate={onNavigate}
        groups={groups}
      />,
    );
    const storeBtn = screen.getByRole('button', { name: 'Workspace Store' });
    expect(storeBtn.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(storeBtn);
    expect(onNavigate).not.toHaveBeenCalled();

    rerender(
      <SettingsNav
        activePanel="workspace-store"
        canManage
        onNavigate={onNavigate}
        groups={groups}
        collapsed
      />,
    );
    const collapsedStoreBtn = screen.getByRole('button', { name: 'Workspace Store' });
    expect(collapsedStoreBtn.getAttribute('title')).toBe('Workspace Store');
    expect(collapsedStoreBtn.getAttribute('aria-current')).toBe('page');
  });
});

describe('useSettingsNavCollapsed', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to expanded (not collapsed)', () => {
    const { result } = renderHook(() => useSettingsNavCollapsed());
    expect(result.current.collapsed).toBe(false);
  });

  it('toggles and persists the choice to localStorage', () => {
    const { result } = renderHook(() => useSettingsNavCollapsed());
    act(() => result.current.toggle());
    expect(result.current.collapsed).toBe(true);
    expect(window.localStorage.getItem(SETTINGS_NAV_COLLAPSED_KEY)).toBe('true');
  });

  it('reads the persisted collapsed state on mount', () => {
    window.localStorage.setItem(SETTINGS_NAV_COLLAPSED_KEY, 'true');
    const { result } = renderHook(() => useSettingsNavCollapsed());
    expect(result.current.collapsed).toBe(true);
  });
});
