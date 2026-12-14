import {
  DollarSign,
  FileText,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useOrgFeatureFlag } from '@features/feature-flags';

export const FOUR_ROOMS_RAIL_FLAG_KEY = 'rail.four_rooms' as const;
export const FOUR_ROOMS_PRIMARY_IDS = [
  'home',
  'cases',
  'verification',
  'financials',
  'auditing',
] as const;
export const FOUR_ROOMS_CORNER_IDS = ['phil', 'team', 'settings'] as const;
export const DEFAULT_CORNER_IDS = ['memory', 'settings'] as const;

const LEAD_MORE_IDS = ['grants', 'donors', 'programs'] as const;
const UNCLAIMED_ORG_ID = 'unclaimed-user-dashboard';

type FourRoomsPrimaryId = (typeof FOUR_ROOMS_PRIMARY_IDS)[number];

export interface FourRoomsNavPill {
  id: string;
  label: string;
  icon: LucideIcon;
  utility?: string;
  hidden?: boolean;
  orgAdminOnly?: boolean;
  freeLimited?: boolean;
  railGroup?: 'primary';
  railOrder?: number;
}

const ROOM_META: Readonly<Record<FourRoomsPrimaryId, readonly [string, LucideIcon, string]>> = {
  home: ['Home', LayoutDashboard, 'Updates, next steps, and the Trail in one place.'],
  cases: ['Cases', Layers, 'Household cases, intake, referrals, and notes.'],
  verification: ['Verification', ShieldCheck, 'Consents, income checks, receipts, and passes.'],
  financials: ['Financials', DollarSign, 'Disbursements, funds, spending, and drawdowns.'],
  auditing: ['Auditing', FileText, 'Proof chains, exceptions, readiness, and CSV exports.'],
};

const allowed = (id: string, allowedTabs?: readonly string[] | null): boolean =>
  !allowedTabs || allowedTabs.includes(id);

export function resolveFourRoomsRail<T extends FourRoomsNavPill>(options: {
  enabled: boolean;
  catalog: readonly T[];
  defaultSplit?: { primary: readonly T[]; more: readonly T[] };
  allowedTabs?: readonly string[] | null;
  omitCornerTeamFromMore?: boolean;
}) {
  const { enabled, catalog, defaultSplit, allowedTabs, omitCornerTeamFromMore = false } = options;
  if (!enabled) {
    if (defaultSplit) {
      return {
        enabled: false,
        primary: [...defaultSplit.primary],
        more: [...defaultSplit.more],
        catalog: [...catalog],
        cornerIds: DEFAULT_CORNER_IDS,
      };
    }
    const visible = catalog.filter(
      (p) => !p.hidden && p.id !== 'discovery-map' && allowed(p.id, allowedTabs),
    );
    const primary = visible
      .filter((p) => p.railGroup === 'primary')
      .sort((a, b) => (a.railOrder ?? 0) - (b.railOrder ?? 0));
    const pSet = new Set(primary.map((p) => p.id));
    return {
      enabled: false,
      primary,
      more: visible.filter((p) => !pSet.has(p.id)),
      catalog: [...catalog],
      cornerIds: DEFAULT_CORNER_IDS,
    };
  }

  const byId = new Map<string, T>(catalog.map((p) => [p.id, p]));
  const rooms = FOUR_ROOMS_PRIMARY_IDS.map((id, railOrder): T => {
    const [label, icon, utility] = ROOM_META[id];
    const base = byId.get(id) ?? ({ id, label, icon } as T);
    return {
      ...base,
      id,
      label,
      icon: base.icon ?? icon,
      utility,
      hidden: undefined,
      orgAdminOnly: undefined,
      railGroup: 'primary',
      railOrder,
    };
  });
  const roomIds = new Set<string>(FOUR_ROOMS_PRIMARY_IDS);
  const demoted = catalog
    .filter(
      (p) =>
        !p.hidden &&
        p.id !== 'discovery-map' &&
        !roomIds.has(p.id) &&
        !(omitCornerTeamFromMore && p.id === 'team') &&
        allowed(p.id, allowedTabs),
    )
    .map((p): T => ({ ...p, railGroup: undefined, railOrder: undefined }));
  const dMap = new Map(demoted.map((p) => [p.id, p]));
  const leadSet = new Set<string>(LEAD_MORE_IDS);
  const more = [
    ...LEAD_MORE_IDS.map((id) => dMap.get(id)).filter((p): p is T => Boolean(p)),
    ...demoted.filter((p) => !leadSet.has(p.id)),
  ];
  const merged = [...catalog];
  for (const room of rooms) {
    const idx = merged.findIndex((p) => p.id === room.id);
    if (idx >= 0) merged[idx] = room;
    else merged.push(room);
  }
  return {
    enabled: true,
    primary: rooms.filter((p) => allowed(p.id, allowedTabs)),
    more,
    catalog: merged,
    cornerIds: FOUR_ROOMS_CORNER_IDS,
  };
}

export function resolveFourRoomsOrgId(
  explicitOrgId: string | null | undefined,
  workspaceContext: Record<string, unknown> | null | undefined,
): string | null {
  for (const raw of [
    explicitOrgId,
    workspaceContext?.dashboardNonprofitId,
    workspaceContext?.nonprofitId,
  ]) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed && trimmed !== UNCLAIMED_ORG_ID) return trimmed;
  }
  return null;
}

export function useFourRoomsRailEnabled(explicitOrgId?: string | null): boolean {
  const ws = useWorkspace() as Record<string, unknown> | null;
  return useOrgFeatureFlag(FOUR_ROOMS_RAIL_FLAG_KEY, resolveFourRoomsOrgId(explicitOrgId, ws));
}
