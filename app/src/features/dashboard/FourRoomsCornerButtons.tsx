import { MessageSquare, Users } from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  resolveFourRoomsRail,
  useFourRoomsRailEnabled,
  type FourRoomsNavPill,
} from './fourRoomsRail';
import type { RailPillLike } from './railToolkitLayout';

export function FourRoomsCornerButtons(p: {
  rootTab: string;
  allowedTabs?: readonly string[] | null;
  className: string;
  philLabel: string;
  teamLabel: string;
  through: (open: () => void) => () => void;
  setActiveTab: (tabId: string) => void;
}) {
  const items = [
    ['phil', p.philLabel, MessageSquare, 'scene-rail-phil'] as const,
    ...(!p.allowedTabs || p.allowedTabs.includes('team')
      ? [['team', p.teamLabel, Users, 'scene-rail-team'] as const]
      : []),
  ];
  return (
    <>
      {items.map(([tab, label, Icon, testId]) => (
        <button
          key={testId}
          type="button"
          className={p.className}
          aria-current={p.rootTab === tab ? 'page' : undefined}
          title={label}
          onClick={p.through(() => p.setActiveTab(tab))}
          data-testid={testId}
        >
          <Icon size={20} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </>
  );
}

export function useToolkitFourRoomsInputs<T extends RailPillLike & { icon: unknown }>(
  orgStorageKey: string,
  defaultSplit: { primary: readonly T[]; more: readonly T[] },
  catalogPills: readonly T[],
  skipOverride?: boolean,
) {
  const ws = useWorkspace() as {
    allowedTabs?: readonly string[] | null;
    dashboardNonprofitId?: string;
    nonprofitId?: string;
  } | null;
  const orgId =
    ws?.dashboardNonprofitId ??
    ws?.nonprofitId ??
    (orgStorageKey !== 'default' ? orgStorageKey : null);
  if (!useFourRoomsRailEnabled(orgId) || skipOverride) {
    return { storageKey: orgStorageKey, defaultSplit, catalog: catalogPills };
  }
  const r = resolveFourRoomsRail({
    enabled: true,
    catalog: catalogPills as unknown as readonly FourRoomsNavPill[],
    allowedTabs: ws?.allowedTabs ?? null,
  });
  return {
    storageKey: `${orgStorageKey}:four-rooms`,
    defaultSplit: {
      primary: r.primary as unknown as readonly T[],
      more: r.more as unknown as readonly T[],
    },
    catalog: r.catalog as unknown as readonly T[],
  };
}
