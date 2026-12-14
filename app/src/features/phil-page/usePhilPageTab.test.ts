import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { usePhilPageTab } from './usePhilPageTab';

function setup(url: string, routeTabId?: string) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: [url] }, children);
  return renderHook(
    ({ route }: { route?: string }) => ({
      ...usePhilPageTab(route),
      search: useLocation().search,
    }),
    { wrapper, initialProps: { route: routeTabId } },
  );
}

const tabParam = (search: string) => new URLSearchParams(search).get('tab');

describe('usePhilPageTab', () => {
  it('opens Active now with no address, and writes each choice to ?tab=', () => {
    const { result } = setup('/dashboard');
    expect(result.current.tab).toBe('now');
    act(() => result.current.selectTab('activity'));
    expect(result.current.tab).toBe('activity');
    expect(tabParam(result.current.search)).toBe('phil:overview:activity');
    act(() => result.current.selectTab('now'));
    expect(tabParam(result.current.search)).toBe('phil:overview');
  });

  it('lets the URL win, then the route, and keeps other params', () => {
    const fromUrl = setup('/dashboard?tab=phil:overview:access&card=x', 'phil:overview:activity');
    expect(fromUrl.result.current.tab).toBe('access');
    act(() => fromUrl.result.current.selectTab('guardrails'));
    expect(new URLSearchParams(fromUrl.result.current.search).get('card')).toBe('x');
    const fromRoute = setup('/dashboard', 'phil:overview:guardrails');
    expect(fromRoute.result.current.tab).toBe('guardrails');
  });

  it('applies a new route once, so a later click is not snapped back', () => {
    const { result, rerender } = setup('/dashboard', 'phil:overview');
    rerender({ route: 'phil:overview:access' });
    expect(result.current.tab).toBe('access');
    rerender({ route: 'phil:overview:access' });
    expect(result.current.tab).toBe('access');
  });
});
