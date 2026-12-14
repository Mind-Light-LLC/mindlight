import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_NAV_PILLS } from '@features/phil';

const mockWorkspace = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const mockFlag = vi.hoisted(() => vi.fn<() => boolean>(() => false));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => mockWorkspace.current,
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => (key === 'rail.four_rooms' ? mockFlag() : false),
}));

import { FourRoomsCornerButtons, useToolkitFourRoomsInputs } from './FourRoomsCornerButtons';

describe('FourRoomsCornerButtons and useToolkitFourRoomsInputs', () => {
  beforeEach(() => {
    mockWorkspace.current = {};
    mockFlag.mockReset();
    mockFlag.mockReturnValue(false);
  });

  it('renders Phil and Team buttons, marks current page, and hides Team when excluded by allowedTabs', () => {
    const setActiveTab = vi.fn();
    const { rerender } = render(
      <FourRoomsCornerButtons
        rootTab="team"
        allowedTabs={null}
        className="rail-item"
        philLabel="Phil"
        teamLabel="Team"
        through={(fn) => fn}
        setActiveTab={setActiveTab}
      />,
    );

    expect(screen.getByTestId('scene-rail-phil')).not.toHaveAttribute('aria-current');
    expect(screen.getByTestId('scene-rail-team')).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByTestId('scene-rail-phil'));
    expect(setActiveTab).toHaveBeenCalledWith('phil');
    fireEvent.click(screen.getByTestId('scene-rail-team'));
    expect(setActiveTab).toHaveBeenCalledWith('team');

    rerender(
      <FourRoomsCornerButtons
        rootTab="phil"
        allowedTabs={['home', 'cases']}
        className="rail-item"
        philLabel="Phil"
        teamLabel="Team"
        through={(fn) => fn}
        setActiveTab={setActiveTab}
      />,
    );
    expect(screen.getByTestId('scene-rail-phil')).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByTestId('scene-rail-team')).toBeNull();
  });

  it('switches toolkit inputs to Four Rooms when rail.four_rooms is enabled and leaves defaults otherwise', () => {
    const split = {
      primary: WORKSPACE_NAV_PILLS.filter((p) => p.railGroup === 'primary'),
      more: WORKSPACE_NAV_PILLS.filter((p) => !p.hidden && p.railGroup !== 'primary'),
    };

    const off = renderHook(() =>
      useToolkitFourRoomsInputs('org-1', split, WORKSPACE_NAV_PILLS, false),
    );
    expect(off.result.current.storageKey).toBe('org-1');
    expect(off.result.current.defaultSplit).toBe(split);

    mockWorkspace.current = { dashboardNonprofitId: 'org-1' };
    mockFlag.mockReturnValue(true);
    const on = renderHook(() =>
      useToolkitFourRoomsInputs('org-1', split, WORKSPACE_NAV_PILLS, false),
    );
    expect(on.result.current.storageKey).toBe('org-1:four-rooms');
    expect(on.result.current.defaultSplit.primary.map((p) => p.id)).toEqual([
      'home',
      'cases',
      'verification',
      'financials',
      'auditing',
    ]);
  });
});
