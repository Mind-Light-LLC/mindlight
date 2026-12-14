import { renderHook } from '@testing-library/react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { WORKSPACE_NAV_PILLS } from '@features/phil';

const mockWorkspace = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const mockFlag = vi.hoisted(() => vi.fn<(key: string, orgId?: string | null) => boolean>());

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => mockWorkspace.current,
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId?: string | null) => mockFlag(key, orgId),
}));

import {
  DEFAULT_CORNER_IDS,
  FOUR_ROOMS_CORNER_IDS,
  FOUR_ROOMS_PRIMARY_IDS,
  FOUR_ROOMS_RAIL_FLAG_KEY,
  resolveFourRoomsOrgId,
  resolveFourRoomsRail,
  useFourRoomsRailEnabled,
} from './fourRoomsRail';

describe('fourRoomsRail', () => {
  beforeEach(() => {
    mockWorkspace.current = {};
    mockFlag.mockReset();
    mockFlag.mockReturnValue(false);
  });

  it('pins the rail.four_rooms flag key, primary room order, and corner order', () => {
    expect(FOUR_ROOMS_RAIL_FLAG_KEY).toBe('rail.four_rooms');
    expect(FOUR_ROOMS_PRIMARY_IDS).toEqual([
      'home',
      'cases',
      'verification',
      'financials',
      'auditing',
    ]);
    expect(FOUR_ROOMS_CORNER_IDS).toEqual(['phil', 'team', 'settings']);
    expect(DEFAULT_CORNER_IDS).toEqual(['memory', 'settings']);
  });

  it('returns the existing primary, More, and corner items untouched when rail.four_rooms is false', () => {
    const defaultPrimary = WORKSPACE_NAV_PILLS.filter((p) => p.railGroup === 'primary');
    const defaultMore = WORKSPACE_NAV_PILLS.filter(
      (p) => !p.hidden && p.id !== 'discovery-map' && p.railGroup !== 'primary',
    );

    const resolved = resolveFourRoomsRail({
      enabled: false,
      catalog: WORKSPACE_NAV_PILLS,
      defaultSplit: { primary: defaultPrimary, more: defaultMore },
    });

    expect(resolved.enabled).toBe(false);
    expect(resolved.primary).toEqual(defaultPrimary);
    expect(resolved.more).toEqual(defaultMore);
    expect(resolved.catalog).toEqual(WORKSPACE_NAV_PILLS);
    expect(resolved.cornerIds).toEqual(['memory', 'settings']);
  });

  it('splits catalog defaults cleanly when rail.four_rooms is false and defaultSplit is omitted', () => {
    const resolved = resolveFourRoomsRail({
      enabled: false,
      catalog: WORKSPACE_NAV_PILLS,
    });

    expect(resolved.primary.map((p) => p.id)).toEqual([
      'home',
      'financials',
      'donors',
      'programs',
      'grants',
    ]);
    expect(resolved.more.map((p) => p.id)).toEqual([
      'events',
      'campaigns',
      'team',
      'team-chat',
      'verification',
    ]);
  });

  it('builds Home | Cases | Verification | Financials | Auditing and moves Grants, Donors, Programs into More when enabled', () => {
    const resolved = resolveFourRoomsRail({
      enabled: true,
      catalog: WORKSPACE_NAV_PILLS,
      omitCornerTeamFromMore: true,
    });

    expect(resolved.enabled).toBe(true);
    expect(resolved.primary.map((p) => p.id)).toEqual([
      'home',
      'cases',
      'verification',
      'financials',
      'auditing',
    ]);
    expect(resolved.primary.map((p) => p.label)).toEqual([
      'Home',
      'Cases',
      'Verification',
      'Financials',
      'Auditing',
    ]);
    expect(resolved.primary.find((p) => p.id === 'verification')?.orgAdminOnly).toBeUndefined();
    expect(resolved.cornerIds).toEqual(['phil', 'team', 'settings']);

    expect(resolved.more.map((p) => p.id)).toEqual([
      'grants',
      'donors',
      'programs',
      'events',
      'campaigns',
      'team-chat',
    ]);
    expect(resolved.catalog.some((p) => p.id === 'cases')).toBe(true);
    expect(resolved.catalog.some((p) => p.id === 'auditing')).toBe(true);
  });

  it('keeps Team in More when omitCornerTeamFromMore is false and honors allowedTabs across rooms', () => {
    const withTeamInMore = resolveFourRoomsRail({
      enabled: true,
      catalog: WORKSPACE_NAV_PILLS,
      omitCornerTeamFromMore: false,
    });
    expect(withTeamInMore.more.map((p) => p.id)).toContain('team');

    const scoped = resolveFourRoomsRail({
      enabled: true,
      catalog: WORKSPACE_NAV_PILLS,
      allowedTabs: ['home', 'cases', 'verification', 'grants', 'programs'],
      omitCornerTeamFromMore: true,
    });
    expect(scoped.primary.map((p) => p.id)).toEqual(['home', 'cases', 'verification']);
    expect(scoped.more.map((p) => p.id)).toEqual(['grants', 'programs']);
  });

  it('resolves organization id and evaluates useOrgFeatureFlag("rail.four_rooms", orgId)', () => {
    expect(resolveFourRoomsOrgId('np-explicit', { dashboardNonprofitId: 'np-ws' })).toBe(
      'np-explicit',
    );
    expect(resolveFourRoomsOrgId(null, { dashboardNonprofitId: 'np-ws' })).toBe('np-ws');
    expect(resolveFourRoomsOrgId('unclaimed-user-dashboard', {})).toBeNull();

    mockWorkspace.current = { dashboardNonprofitId: 'org-safety-net' };
    mockFlag.mockImplementation(
      (key, orgId) => key === 'rail.four_rooms' && orgId === 'org-safety-net',
    );

    const { result } = renderHook(() => useFourRoomsRailEnabled());
    expect(result.current).toBe(true);
    expect(mockFlag).toHaveBeenCalledWith('rail.four_rooms', 'org-safety-net');
  });
});
