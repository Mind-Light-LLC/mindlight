import { describe, expect, it } from 'vitest';

import { resolveWorkspaceId, WORKSPACE_ALIASES } from './workspaceDescriptors';
import { WORKSPACE_REGISTRY, getWorkspaceDescriptor } from './workspaceRegistry';
import { buildProgramWorkspaceTabId } from '@lib/programWorkspace.constants';

/**
 * Routing is a pure function now, so it can be tested without mounting React.
 * The mount matrix in DashboardViewManager.test.tsx still proves the wiring;
 * this proves the RULES, including the cases that only differ by one character.
 */
describe('resolveWorkspaceId', () => {
  it('returns a plain tab id unchanged', () => {
    expect(resolveWorkspaceId('financials')).toBe('financials');
    expect(resolveWorkspaceId('team')).toBe('team');
  });

  it('forwards defensive retired workspace aliases (trail, tasks, board) to live descriptors', () => {
    expect(WORKSPACE_ALIASES).toEqual({
      trail: 'home',
      tasks: 'home',
      board: 'team',
    });
    expect(resolveWorkspaceId('trail')).toBe('home');
    expect(resolveWorkspaceId('trail:audit')).toBe('home');
    expect(resolveWorkspaceId('tasks')).toBe('home');
    expect(resolveWorkspaceId('board')).toBe('team');
  });

  it('falls back to home for an empty tab', () => {
    expect(resolveWorkspaceId('')).toBe('home');
  });

  it('routes parameterised settings and grants to their base workspace', () => {
    expect(resolveWorkspaceId('settings')).toBe('settings');
    expect(resolveWorkspaceId('settings:integrations')).toBe('settings');
    expect(resolveWorkspaceId('grants')).toBe('grants');
    expect(resolveWorkspaceId('grants:app-42')).toBe('grants');
  });

  /**
   * D1.5b. Every workspace's `<workspace>:<subTab>` address routes to that
   * workspace, not only settings and grants. Until 2026-09-02 `team:directory`
   * (a navigable Phil target) rendered the not-found panel.
   */
  it('routes any <workspace>:<subTab> address to its workspace', () => {
    expect(resolveWorkspaceId('team:directory')).toBe('team');
    expect(resolveWorkspaceId('donors:segments')).toBe('donors');
    expect(resolveWorkspaceId('financials:spending:inbox')).toBe('financials');
    expect(resolveWorkspaceId('discovery-map:public-profile')).toBe('discovery-map');
    expect(resolveWorkspaceId('events:calendar')).toBe('events');
  });

  it('routes a program-scoped tab to the Programs workspace', () => {
    expect(resolveWorkspaceId(buildProgramWorkspaceTabId('prog-7'))).toBe('programs');
  });

  /**
   * The one input where a prefix match and the real parser disagree. A bare
   * `programs:workspace:` has no id, the parser returns null, and the old
   * switch let it fall through to the not-found panel. Resolving it to the
   * scoped workspace would open one with `programId: null`.
   */
  it('does NOT treat an id-less program tab as the scoped workspace', () => {
    const bare = buildProgramWorkspaceTabId('');
    expect(resolveWorkspaceId(bare)).not.toBe('programs');
    expect(getWorkspaceDescriptor(resolveWorkspaceId(bare))).toBeUndefined();
  });

  it('leaves an unknown tab unresolvable, so the caller can show not-found', () => {
    expect(getWorkspaceDescriptor(resolveWorkspaceId('does-not-exist'))).toBeUndefined();
  });
});

describe('WORKSPACE_REGISTRY', () => {
  it('has no duplicate ids', () => {
    const ids = WORKSPACE_REGISTRY.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every workspace an error-boundary name', () => {
    for (const d of WORKSPACE_REGISTRY) {
      expect(d.boundary.length).toBeGreaterThan(0);
    }
  });

  /**
   * Load-bearing, not stylistic: two workspace bodies import back into
   * `@components/dashboard`, so a statically imported registry closes an import
   * cycle and blanks the app at boot (as it did on 2026-08-03). React.lazy
   * defers the edge to render time. A lazy component is an object with a
   * `$$typeof` of `react.lazy`, never a plain function.
   */
  it('keeps every body lazy so the registry never closes an import cycle', () => {
    for (const d of WORKSPACE_REGISTRY) {
      expect(typeof d.body).toBe('object');
      expect(String((d.body as { $$typeof?: symbol }).$$typeof)).toContain('lazy');
    }
  });

  it('resolves every alias target to a real descriptor', () => {
    for (const target of Object.values(WORKSPACE_ALIASES)) {
      expect(getWorkspaceDescriptor(target)).toBeDefined();
    }
  });

  /**
   * D1.5b. A `<workspace>:<subTab>` address (Phil's navigate_user, a boot deep
   * link) must reach EVERY body as `routeTabId`, or the body resolves and then
   * opens on its default, which is what `team:directory` did until 2026-09-02.
   */
  it('passes the full tab id to every body as routeTabId', () => {
    for (const d of WORKSPACE_REGISTRY) {
      expect(d.params, `${d.id} passes no params`).toBeDefined();
      const address = `${d.id}:some-sub-tab`;
      expect(d.params?.(address).routeTabId, `${d.id} drops the route`).toBe(address);
    }
  });
});
