import React from 'react';
import { describe, expect, it } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, useNavigationType, useSearchParams } from 'react-router';

import {
  buildWorkspaceTabId,
  parseWorkspaceSubTab,
  useWorkspaceSubTabNavModel,
} from './useWorkspaceSubTabNavModel';

/**
 * The one sub-tab model (DR-010, D1.5b), exercised on synthetic groups so the
 * rules are pinned once here and every workspace body inherits them. Each
 * body's own routing test proves it is wired to this hook; this file proves
 * what the hook does.
 */

const GROUPS = [
  { id: 'plan', children: [{ id: 'overview' }, { id: 'calendar' }] },
  { id: 'money', children: [{ id: 'ticketing' }] },
];

function UrlProbe() {
  const [params] = useSearchParams();
  const navigationType = useNavigationType();
  return (
    <>
      <div data-testid="tab">{params.get('tab') ?? ''}</div>
      <div data-testid="dtab">{params.get('dtab') ?? ''}</div>
      <div data-testid="keep">{params.get('keep') ?? ''}</div>
      <div data-testid="navigation-type">{navigationType}</div>
    </>
  );
}

type Options = Parameters<typeof useWorkspaceSubTabNavModel>[2];

function Harness({ options = {} }: { options?: Options }) {
  const { activeTab, setActiveTab } = useWorkspaceSubTabNavModel('events', GROUPS, options);
  return (
    <>
      <div data-testid="active">{activeTab}</div>
      <button onClick={() => setActiveTab('calendar')}>calendar</button>
      <button onClick={() => setActiveTab('ticketing')}>ticketing</button>
    </>
  );
}

function mount(url: string, options?: Options) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <UrlProbe />
      <Harness options={options} />
    </MemoryRouter>,
  );
}

const active = () => screen.getByTestId('active').textContent;
const tab = () => screen.getByTestId('tab').textContent;

describe('parseWorkspaceSubTab', () => {
  it('returns the first segment after the workspace prefix', () => {
    expect(parseWorkspaceSubTab('donors:segments', 'donors')).toBe('segments');
    expect(parseWorkspaceSubTab('financials:spending:inbox', 'financials')).toBe('spending');
  });

  it('returns null for a bare id, another workspace, or a non-string', () => {
    expect(parseWorkspaceSubTab('donors', 'donors')).toBeNull();
    expect(parseWorkspaceSubTab('team:directory', 'donors')).toBeNull();
    expect(parseWorkspaceSubTab('donors:', 'donors')).toBeNull();
    expect(parseWorkspaceSubTab(null, 'donors')).toBeNull();
    expect(parseWorkspaceSubTab(undefined, 'donors')).toBeNull();
  });

  it('round-trips through buildWorkspaceTabId', () => {
    expect(parseWorkspaceSubTab(buildWorkspaceTabId('team', 'phil'), 'team')).toBe('phil');
  });
});

describe('useWorkspaceSubTabNavModel', () => {
  it('opens on the default when the URL and the route say nothing', () => {
    mount('/', { defaultSubTab: 'calendar' });
    expect(active()).toBe('calendar');
    // Nothing is written until someone chooses.
    expect(tab()).toBe('');
  });

  it('opens on the first visible tab with no default', () => {
    mount('/');
    expect(active()).toBe('overview');
  });

  it('reads its own workspace out of ?tab= and ignores another workspace', () => {
    mount('/?tab=events:ticketing');
    expect(active()).toBe('ticketing');
  });

  it('ignores ?tab= when it names another workspace', () => {
    mount('/?tab=donors:ticketing', { defaultSubTab: 'overview' });
    expect(active()).toBe('overview');
  });

  it('writes the qualified address on change, replacing the history entry', () => {
    mount('/?keep=1');
    act(() => screen.getByText('calendar').click());
    expect(active()).toBe('calendar');
    expect(tab()).toBe('events:calendar');
    expect(screen.getByTestId('navigation-type').textContent).toBe('REPLACE');
    // Other params survive the write.
    expect(screen.getByTestId('keep').textContent).toBe('1');
  });

  it('opens on the registry route and lets a later click win', () => {
    mount('/', { routeTabId: 'events:ticketing' });
    expect(active()).toBe('ticketing');
    // Seeding from the route writes nothing: the shell already mirrors a
    // sub-addressed activeTab into `?tab=`, and the first click owns it from
    // then on.
    expect(tab()).toBe('');
    act(() => screen.getByText('calendar').click());
    // The latch: the same routeTabId does not snap the tab back on re-render.
    expect(active()).toBe('calendar');
    expect(tab()).toBe('events:calendar');
  });

  it('applies a route that disagrees with a stale URL, once', () => {
    // A Phil navigate arrives while the URL still says what the user last
    // clicked: the NEW route wins and is written, then clicks win again.
    mount('/?tab=events:calendar', { routeTabId: 'events:ticketing' });
    expect(active()).toBe('ticketing');
    expect(tab()).toBe('events:ticketing');
    act(() => screen.getByText('calendar').click());
    expect(active()).toBe('calendar');
    expect(tab()).toBe('events:calendar');
  });

  it('ignores a bare route', () => {
    mount('/', { routeTabId: 'events', defaultSubTab: 'calendar' });
    expect(active()).toBe('calendar');
    expect(tab()).toBe('');
  });

  it('reads a legacy param as a bare sub-tab and retires it on the next write', () => {
    mount('/?dtab=ticketing', { legacyParam: 'dtab' });
    expect(active()).toBe('ticketing');
    act(() => screen.getByText('calendar').click());
    expect(tab()).toBe('events:calendar');
    expect(screen.getByTestId('dtab').textContent).toBe('');
  });

  it('never touches the URL when unbound (an embed under another workspace)', () => {
    mount('/?tab=programs:overview', { bound: false, defaultSubTab: 'overview' });
    expect(active()).toBe('overview');
    act(() => screen.getByText('ticketing').click());
    expect(active()).toBe('ticketing');
    expect(tab()).toBe('programs:overview');
  });

  it('clamps an id the body cannot show without rewriting the URL', () => {
    // `grants:<applicationId>` is an application, not a lens; the URL keeps
    // the address that was asked for, the body renders a real tab.
    mount('/?tab=events:app-42');
    expect(active()).toBe('overview');
    expect(tab()).toBe('events:app-42');
  });

  it('opens a group id on its first child', () => {
    mount('/?tab=events:money');
    expect(active()).toBe('ticketing');
  });

  it('keeps an off-nav destination', () => {
    mount('/?tab=events:audit', { offNavIds: ['audit'] });
    expect(active()).toBe('audit');
  });

  it('routes a retired id to its stated home', () => {
    mount('/?tab=events:payouts', { retiredHomes: { payouts: 'ticketing' } });
    expect(active()).toBe('ticketing');
  });

  it('hides deferred tabs and reports whether a bar is worth drawing', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter>{children}</MemoryRouter>
    );
    const { result } = renderHook(
      () =>
        useWorkspaceSubTabNavModel('events', GROUPS, {
          deferredOverride: ['calendar', 'ticketing'],
        }),
      { wrapper },
    );
    expect(result.current.visibleGroups.map((g) => g.id)).toEqual(['plan']);
    expect(result.current.showNav).toBe(false);
  });

  it('keeps setActiveTab stable across URL changes', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter>{children}</MemoryRouter>
    );
    const { result } = renderHook(() => useWorkspaceSubTabNavModel('events', GROUPS), {
      wrapper,
    });
    const first = result.current.setActiveTab;
    act(() => result.current.setActiveTab('calendar'));
    expect(result.current.activeTab).toBe('calendar');
    // A body may list the setter as an effect dependency (Campaigns does for
    // its Phil handoff listener) without re-running that effect per click.
    expect(result.current.setActiveTab).toBe(first);
  });
});
