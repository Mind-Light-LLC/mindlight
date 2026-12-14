import { describe, expect, it } from 'vitest';
import { clampActiveSubTab, filterDeferredSubTabs } from './workspaceDeferredSubTabs';

/**
 * Generic clamp behaviour, on synthetic groups.
 *
 * The finance retirement map is exercised where it lives, in
 * `src/features/financials/utils/financialsTabGroups.test.ts`: importing it here
 * would be a deep import into a feature, which the import rule forbids and
 * which a test is not a good enough reason to relax.
 */

const groups = [
  { id: 'g1', children: [{ id: 'alpha' }, { id: 'beta' }] },
  { id: 'g2', children: [{ id: 'gamma' }] },
];

describe('clampActiveSubTab', () => {
  it('leaves a visible tab alone', () => {
    expect(clampActiveSubTab('beta', groups)).toBe('beta');
  });

  it('falls back to the first visible tab for an unknown id', () => {
    expect(clampActiveSubTab('missing', groups)).toBe('alpha');
  });

  it('routes a retired id to its stated home', () => {
    expect(clampActiveSubTab('retired', groups, { retired: 'gamma' })).toBe('gamma');
  });

  it('ignores a home that is itself hidden', () => {
    // A stale mapping must degrade to the generic fallback, never to a surface
    // that is not rendering.
    expect(clampActiveSubTab('retired', groups, { retired: 'nowhere' })).toBe('alpha');
  });

  it('prefers the visible tab over its own retirement entry', () => {
    // Order matters: a tab that came back must not keep being redirected.
    expect(clampActiveSubTab('beta', groups, { beta: 'gamma' })).toBe('beta');
  });

  it('keeps an off-nav destination (a governance lens reachable by deep link only)', () => {
    expect(clampActiveSubTab('audit', groups, undefined, ['audit'])).toBe('audit');
  });

  it('opens a group id on its first child, as clicking the group pill does', () => {
    // Phil's catalog addresses `programs:campaigns`, which is a GROUP.
    expect(clampActiveSubTab('g1', groups)).toBe('alpha');
    expect(clampActiveSubTab('g2', groups)).toBe('gamma');
  });

  it('checks a child id before a group id when the two collide', () => {
    // Giving Map groups carry themselves as their only child, so the child
    // match has to win or a single-child group would look like a redirect.
    const selfNamed = [{ id: 'live-map', children: [{ id: 'live-map' }] }];
    expect(clampActiveSubTab('live-map', selfNamed)).toBe('live-map');
  });

  it('leaves the id alone when nothing is visible to clamp to', () => {
    expect(clampActiveSubTab('anything', [], { anything: 'gamma' })).toBe('anything');
  });
});

describe('filterDeferredSubTabs', () => {
  it('drops deferred children and any group left empty', () => {
    const out = filterDeferredSubTabs(groups, ['gamma']);
    expect(out.map((g) => g.id)).toEqual(['g1']);
  });

  it('keeps a group whose children are only partly deferred', () => {
    const out = filterDeferredSubTabs(groups, ['alpha']);
    expect(out.map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(out[0].children.map((c) => c.id)).toEqual(['beta']);
  });
});
