import { describe, expect, it } from 'vitest';
import {
  STAKEHOLDER_PREVIEW_KINDS,
  STAKEHOLDER_PREVIEW_META,
  buildStakeholderPreviewPrincipalContext,
  parseStakeholderPreviewKind,
  toStakeholderPreviewRailTabKey,
} from './stakeholderWorkspacesPreviewFixtures';

describe('stakeholderWorkspacesPreviewFixtures', () => {
  it('defines preview metadata for every stakeholder workspace kind', () => {
    expect(STAKEHOLDER_PREVIEW_KINDS).toEqual([
      'foundation',
      'nonprofit',
      'beneficiary',
      'donor',
      'corporate',
    ]);
    for (const kind of [...STAKEHOLDER_PREVIEW_KINDS, 'board'] as const) {
      expect(STAKEHOLDER_PREVIEW_META[kind].kind).toBe(kind);
      expect(STAKEHOLDER_PREVIEW_META[kind].orgName.length).toBeGreaterThan(0);
      expect(STAKEHOLDER_PREVIEW_META[kind].defaultRoom.length).toBeGreaterThan(0);
    }
  });

  it('parses known stakeholder kinds and falls back to foundation', () => {
    expect(parseStakeholderPreviewKind('corporate')).toBe('corporate');
    expect(parseStakeholderPreviewKind('beneficiary')).toBe('beneficiary');
    expect(parseStakeholderPreviewKind('board')).toBe('board');
    expect(parseStakeholderPreviewKind('unknown')).toBe('foundation');
    expect(parseStakeholderPreviewKind(null)).toBe('foundation');
  });

  it('maps rail tab keys and builds inert vs stakeholder principal contexts', () => {
    expect(toStakeholderPreviewRailTabKey('nonprofit', 'financials')).toBe('finances');
    expect(toStakeholderPreviewRailTabKey('nonprofit', 'verification')).toBe('compliance');
    expect(toStakeholderPreviewRailTabKey('foundation', 'financials')).toBe('financials');

    const npCtx = buildStakeholderPreviewPrincipalContext('nonprofit', 'Org');
    expect(npCtx.activePrincipal).toBeNull();

    const fdCtx = buildStakeholderPreviewPrincipalContext('foundation', 'East Bay');
    expect(fdCtx.principalKind).toBe('foundation');
    expect(fdCtx.activePrincipal?.ein).toBe('94-1234567');

    const bdCtx = buildStakeholderPreviewPrincipalContext('board', 'Board');
    expect(bdCtx.activePrincipal?.linkedNonprofitId).toBe('np-san-lorenzo-1');
  });
});
