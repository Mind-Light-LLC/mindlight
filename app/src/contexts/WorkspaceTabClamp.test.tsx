import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceTabClamp } from './WorkspaceTabClamp';

interface MockWorkspaceSlice {
  nonprofitId?: string;
  planTier?: string;
  isDemoMode?: boolean;
}

const mocks = vi.hoisted(() => ({
  workspace: {
    nonprofitId: 'np-101',
    planTier: 'plus',
    isDemoMode: false,
  } as MockWorkspaceSlice,
  setMonitoringOrganization: vi.fn(),
  trackEvent: vi.fn(),
}));

vi.mock('@lib/monitoring', () => ({
  setMonitoringOrganization: mocks.setMonitoringOrganization,
  trackEvent: mocks.trackEvent,
}));

vi.mock('./WorkspaceContext', () => ({
  useWorkspace: () => mocks.workspace,
}));

describe('WorkspaceTabClamp', () => {
  beforeEach(() => {
    mocks.workspace = {
      nonprofitId: 'np-101',
      planTier: 'plus',
      isDemoMode: false,
    };
    mocks.setMonitoringOrganization.mockReset();
    mocks.trackEvent.mockReset();
  });

  it('syncs organization monitoring context and handles missing org or demo traits cleanly', () => {
    const { container, rerender } = render(
      <WorkspaceTabClamp allowedTabs={null} activeTab="phil" />,
    );

    expect(container.firstChild).toBeNull();
    expect(mocks.setMonitoringOrganization).toHaveBeenCalledTimes(1);
    expect(mocks.setMonitoringOrganization).toHaveBeenCalledWith('np-101', {
      plan_tier: 'plus',
      is_demo: false,
    });

    mocks.workspace = {
      nonprofitId: undefined,
      planTier: undefined,
      isDemoMode: true,
    };
    rerender(<WorkspaceTabClamp allowedTabs={null} activeTab="phil" />);

    expect(mocks.setMonitoringOrganization).toHaveBeenLastCalledWith(null, {
      plan_tier: undefined,
      is_demo: true,
    });
  });

  it('emits sanitized workspace_tab_switched events only on distinct tab transitions', () => {
    const { rerender } = render(<WorkspaceTabClamp allowedTabs={null} />);
    expect(mocks.trackEvent).not.toHaveBeenCalled();

    rerender(<WorkspaceTabClamp allowedTabs={null} activeTab="phil" />);
    expect(mocks.trackEvent).not.toHaveBeenCalled();

    rerender(<WorkspaceTabClamp allowedTabs={null} activeTab="grants" />);
    expect(mocks.trackEvent).toHaveBeenCalledTimes(1);
    expect(mocks.trackEvent).toHaveBeenLastCalledWith('workspace_tab_switched', {
      tab: 'grants',
      previous_tab: 'phil',
      is_demo: false,
    });

    rerender(
      <WorkspaceTabClamp
        allowedTabs={null}
        activeTab="programs:workspace:550e8400-e29b-41d4-a716-446655440000"
      />,
    );
    expect(mocks.trackEvent).toHaveBeenCalledTimes(2);
    expect(mocks.trackEvent).toHaveBeenLastCalledWith('workspace_tab_switched', {
      tab: 'programs:custom_workspace',
      previous_tab: 'grants',
      is_demo: false,
    });

    // Navigating between two custom UUID tabs collapses to the same bucket without re-firing.
    rerender(
      <WorkspaceTabClamp
        allowedTabs={null}
        activeTab="custom:11111111-2222-3333-4444-555555555555"
      />,
    );
    expect(mocks.trackEvent).toHaveBeenCalledTimes(2);
  });

  it('leaves allowed tabs untouched and clamps disallowed tabs using phil, overview, or first-tab fallback', () => {
    const setActiveTab = vi.fn();

    // Unrestricted workspace (allowedTabs === null) never redirects.
    const { rerender } = render(
      <WorkspaceTabClamp allowedTabs={null} activeTab="finance" setActiveTab={setActiveTab} />,
    );
    expect(setActiveTab).not.toHaveBeenCalled();

    // Sub-tab under an allowed root stays permitted.
    rerender(
      <WorkspaceTabClamp
        allowedTabs={['grants', 'phil']}
        activeTab="grants:pipeline"
        setActiveTab={setActiveTab}
      />,
    );
    expect(setActiveTab).not.toHaveBeenCalled();

    // Disallowed tab prefers 'phil' when present in allowlist.
    rerender(
      <WorkspaceTabClamp
        allowedTabs={['donors', 'phil']}
        activeTab="finance"
        setActiveTab={setActiveTab}
      />,
    );
    expect(setActiveTab).toHaveBeenLastCalledWith('phil');

    // Falls back to 'overview' when 'phil' is absent.
    setActiveTab.mockClear();
    rerender(
      <WorkspaceTabClamp
        allowedTabs={['donors', 'overview']}
        activeTab="finance"
        setActiveTab={setActiveTab}
      />,
    );
    expect(setActiveTab).toHaveBeenLastCalledWith('overview');

    // Falls back to the first allowed tab when neither 'phil' nor 'overview' is listed.
    setActiveTab.mockClear();
    rerender(
      <WorkspaceTabClamp
        allowedTabs={['donors', 'grants']}
        activeTab="finance"
        setActiveTab={setActiveTab}
      />,
    );
    expect(setActiveTab).toHaveBeenLastCalledWith('donors');

    // Empty allowlist falls back safely to 'phil'.
    setActiveTab.mockClear();
    rerender(
      <WorkspaceTabClamp allowedTabs={[]} activeTab="finance" setActiveTab={setActiveTab} />,
    );
    expect(setActiveTab).toHaveBeenLastCalledWith('phil');
  });
});
