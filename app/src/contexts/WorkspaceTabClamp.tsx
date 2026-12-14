import { useEffect, useRef } from 'react';
import { setMonitoringOrganization, trackEvent } from '@lib/monitoring';
import { sanitizeWorkspaceTabForTelemetry } from '@lib/monitoringActions';
import { isDashboardTabAllowed } from '@lib/workspaceDashboardAllowlist';
import { useWorkspace } from './WorkspaceContext';

type WorkspaceTabClampProps = {
  allowedTabs: string[] | null;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
};

/**
 * When allowedTabs is non-null, redirects away from tabs outside the allowlist
 * (including implicit settings/overview handled upstream). Also syncs active
 * organization grouping and privacy-safe workspace tab transitions to PostHog.
 */
export function WorkspaceTabClamp({
  allowedTabs,
  activeTab,
  setActiveTab,
}: WorkspaceTabClampProps) {
  const ws = useWorkspace() as {
    nonprofitId?: string;
    planTier?: string;
    isDemoMode?: boolean;
  };
  const prevTabRef = useRef<string | null>(null);

  useEffect(() => {
    setMonitoringOrganization(ws.nonprofitId ?? null, {
      plan_tier: typeof ws.planTier === 'string' ? ws.planTier : undefined,
      is_demo: Boolean(ws.isDemoMode),
    });
  }, [ws.nonprofitId, ws.planTier, ws.isDemoMode]);

  useEffect(() => {
    if (!activeTab) return;
    const normalized = sanitizeWorkspaceTabForTelemetry(activeTab);
    const previous = prevTabRef.current;
    if (previous !== null && previous !== normalized) {
      trackEvent('workspace_tab_switched', {
        tab: normalized,
        previous_tab: previous,
        is_demo: Boolean(ws.isDemoMode),
      });
    }
    prevTabRef.current = normalized;
  }, [activeTab, ws.isDemoMode]);

  useEffect(() => {
    if (!activeTab || !setActiveTab || allowedTabs === null) return;
    if (!isDashboardTabAllowed(activeTab, allowedTabs)) {
      const fallback = allowedTabs.includes('phil')
        ? 'phil'
        : allowedTabs.includes('overview')
          ? 'overview'
          : allowedTabs[0] || 'phil';
      setActiveTab(fallback);
    }
  }, [allowedTabs, activeTab, setActiveTab]);

  return null;
}
