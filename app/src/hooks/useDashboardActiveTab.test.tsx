import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, useNavigate } from 'react-router';

import { WORKSPACE_REGISTRY } from '@config/workspaceRegistry';
import { resolveKnownDashboardTab, useDashboardActiveTab } from './useDashboardActiveTab';

const STORAGE_KEY = 'mindlight_active_dashboard_tab';

function wrapperAt(url: string) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>;
  };
}

describe('resolveKnownDashboardTab', () => {
  it('keeps every registered workspace id', () => {
    for (const descriptor of WORKSPACE_REGISTRY) {
      expect(resolveKnownDashboardTab(descriptor.id)).toBe(descriptor.id);
    }
  });

  it('keeps sub-tab addresses of a known workspace', () => {
    expect(resolveKnownDashboardTab('donors:segments')).toBe('donors:segments');
    expect(resolveKnownDashboardTab('verification:filing')).toBe('verification:filing');
  });

  it('sends an id no workspace answers to the default, Phil', () => {
    expect(resolveKnownDashboardTab('knowledge-hub')).toBe('phil');
    expect(resolveKnownDashboardTab('knowledge-hub:audit')).toBe('phil');
    expect(resolveKnownDashboardTab('not-a-workspace')).toBe('phil');
  });

  it('falls back to Phil for retired legacy aliases and null', () => {
    expect(resolveKnownDashboardTab('overview')).toBe('phil');
    expect(resolveKnownDashboardTab('volunteers')).toBe('phil');
    expect(resolveKnownDashboardTab(null)).toBe('phil');
  });

  it('keeps Corporate and all 6 stakeholder discipline room tabs clickable and routable', () => {
    const stakeholderTabs = [
      'giving',
      'volunteering',
      'impact-proof',
      'vetting',
      'receipts',
      'channels',
      'fiduciary',
      'audit-review',
      'packets',
      'resolutions',
      'fiduciary-log',
      'rfps',
      'grantees',
      'drawdowns',
      'compliance-standing',
      'site-visits',
      'citation-trail',
      'tax-receipts',
      'impact-updates',
      'wallet-pass',
      'pantry',
      'appointments',
      'documents',
      'custom:winter-food-cohort',
    ];
    for (const tab of stakeholderTabs) {
      expect(resolveKnownDashboardTab(tab)).toBe(tab);
    }
  });
});

describe('useDashboardActiveTab', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('does not persist an unknown tab, so the next visit opens on Phil', async () => {
    const first = renderHook(() => useDashboardActiveTab(), {
      wrapper: wrapperAt('/dashboard?tab=verification'),
    });
    expect(first.result.current.activeTab).toBe('verification');

    act(() => first.result.current.setActiveTab('knowledge-hub'));

    await waitFor(() => expect(first.result.current.activeTab).toBe('phil'));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('phil');
    first.unmount();

    const next = renderHook(() => useDashboardActiveTab(), { wrapper: wrapperAt('/dashboard') });
    expect(next.result.current.activeTab).toBe('phil');
  });

  it('restores Phil over an unknown tab already sitting in localStorage', () => {
    localStorage.setItem(STORAGE_KEY, 'knowledge-hub');
    const { result } = renderHook(() => useDashboardActiveTab(), {
      wrapper: wrapperAt('/dashboard'),
    });
    expect(result.current.activeTab).toBe('phil');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('phil');
  });

  it('opens Phil for a bookmarked unknown ?tab=', () => {
    const { result } = renderHook(() => useDashboardActiveTab(), {
      wrapper: wrapperAt('/dashboard?tab=knowledge-hub'),
    });
    expect(result.current.activeTab).toBe('phil');
  });

  it('still restores a known tab from localStorage', () => {
    localStorage.setItem(STORAGE_KEY, 'grants');
    const { result } = renderHook(() => useDashboardActiveTab(), {
      wrapper: wrapperAt('/dashboard'),
    });
    expect(result.current.activeTab).toBe('grants');
  });

  it('syncs activeTab when ?tab= updates on an external navigation or redirect', async () => {
    let goTo: (to: string) => void = () => undefined;
    function NavBridge({ children }: { children: React.ReactNode }) {
      const nav = useNavigate();
      goTo = (to: string) => nav(to, { replace: true });
      return <>{children}</>;
    }
    const { result } = renderHook(() => useDashboardActiveTab(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <MemoryRouter initialEntries={['/dashboard/np-1?tab=home']}>
          <NavBridge>{children}</NavBridge>
        </MemoryRouter>
      ),
    });
    expect(result.current.activeTab).toBe('home');

    act(() => goTo('/dashboard/np-1?tab=grants'));

    await waitFor(() => expect(result.current.activeTab).toBe('grants'));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('grants');
  });
});
