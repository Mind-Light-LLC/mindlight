import { describe, it, expect } from 'vitest';
import {
  buildPortfolioTabGroups,
  ALL_SUBTABS,
  DEFAULT_SUBTAB,
  GOVERNANCE_SUBTABS,
  GROUP_DEFAULT_SUBTAB,
  SUBTAB_LABELS,
} from './portfolioNavModel';

describe('buildPortfolioTabGroups', () => {
  it('exposes three direct destinations without nesting guidance under saved answers', () => {
    const groups = buildPortfolioTabGroups();
    expect(groups.map((g) => g.id)).toEqual(['timeline', 'library', 'guide']);
    expect(groups.map((g) => g.label)).toEqual(['Overview', 'Answer Library', 'Grant Guide']);
  });

  it('gives each group a single child so there is no redundant sub-row', () => {
    const groups = buildPortfolioTabGroups();
    const childIds = (id: string) =>
      groups.find((g) => g.id === id)?.children.map((c) => c.id) ?? [];
    expect(childIds('timeline')).toEqual(['applications']);
    expect(childIds('library')).toEqual(['library']);
    expect(childIds('guide')).toEqual(['playbooks']);
  });

  it('keeps approvals and audit out of the primary nav', () => {
    const navSubtabs = buildPortfolioTabGroups().flatMap((g) => g.children.map((c) => c.id));
    expect(navSubtabs).not.toContain('approvals');
    expect(navSubtabs).not.toContain('audit');
  });

  it('carries the grants accent on every group', () => {
    const groups = buildPortfolioTabGroups();
    expect(groups.every((g) => g.color === '#9B59B6')).toBe(true);
  });

  it('keeps Discover out by default and adds it under timeline when discoverEnabled is true', () => {
    const off = buildPortfolioTabGroups({ discoverEnabled: false });
    expect(off.map((g) => g.id)).toEqual(['timeline', 'library', 'guide']);
    expect(off.find((g) => g.id === 'timeline')?.children.map((c) => c.id)).toEqual([
      'applications',
    ]);

    const enabled = buildPortfolioTabGroups({ discoverEnabled: true });
    expect(enabled.map((g) => g.id)).toEqual(['timeline', 'library', 'guide']);
    const timeline = enabled.find((g) => g.id === 'timeline');
    expect(timeline?.color).toBe('#9B59B6');
    expect(timeline?.children.map((c) => c.id)).toEqual(['applications', 'discover']);
  });
});

describe('portfolio nav constants', () => {
  it('defaults to the applications subtab', () => {
    expect(DEFAULT_SUBTAB).toBe('applications');
  });

  it('maps each group to its default landing subtab', () => {
    expect(GROUP_DEFAULT_SUBTAB).toEqual({
      timeline: 'applications',
      library: 'library',
      guide: 'playbooks',
    });
  });

  it('still accepts approvals and audit as valid destinations, so deep links resolve', () => {
    expect(ALL_SUBTABS).toContain('approvals');
    expect(ALL_SUBTABS).toContain('audit');
    expect(ALL_SUBTABS).toContain('playbooks');
    expect(GOVERNANCE_SUBTABS).toEqual(['approvals', 'audit']);
  });

  it('lists every valid subtab without duplicates and drops timeline as a key', () => {
    expect(new Set(ALL_SUBTABS).size).toBe(ALL_SUBTABS.length);
    expect(ALL_SUBTABS).not.toContain('timeline' as unknown as 'applications');
    expect(ALL_SUBTABS).not.toContain('discovery' as unknown as 'applications');
    expect(ALL_SUBTABS).not.toContain('settings' as unknown as 'applications');
    expect(ALL_SUBTABS).not.toContain('workspace' as unknown as string);
  });

  it('labels every subtab, including the ones off the nav', () => {
    for (const subtab of ALL_SUBTABS) {
      expect(SUBTAB_LABELS[subtab]).toBeTruthy();
    }
    expect(ALL_SUBTABS).toContain('discover');
    expect(SUBTAB_LABELS.applications).toBe('Overview');
    expect(SUBTAB_LABELS.library).toBe('Answer Library');
    expect(SUBTAB_LABELS.discover).toBe('Discover');
  });
});
