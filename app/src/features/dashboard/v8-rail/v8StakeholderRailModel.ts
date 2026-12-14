import {
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  DollarSign,
  FileText,
  Globe,
  Heart,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Route,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  isDashboardStakeholderKind,
  roomsForStakeholder,
  type CatalogIconName,
  type DashboardStakeholderKind,
  type StakeholderPrincipalKind,
  type StakeholderRoleTier,
  type StakeholderRoomDefinition,
} from '@api';

export interface StakeholderHatDescriptor {
  kind: StakeholderPrincipalKind;
  badgeLabel: string;
  Icon: LucideIcon;
  cw: string;
  defaultPlaceholder: string;
}

export const STAKEHOLDER_HAT_DESCRIPTORS: Readonly<
  Record<StakeholderPrincipalKind, StakeholderHatDescriptor>
> = {
  nonprofit: {
    kind: 'nonprofit',
    badgeLabel: 'Nonprofit',
    Icon: Building2,
    cw: 'programs',
    defaultPlaceholder: 'Ask Phil about grants, donors, or programs',
  },
  board: {
    kind: 'board',
    badgeLabel: 'Board Seat',
    Icon: ShieldCheck,
    cw: 'verification',
    defaultPlaceholder: 'Ask Phil about fiduciary summaries, packets, or board votes',
  },
  foundation: {
    kind: 'foundation',
    badgeLabel: 'Foundation',
    Icon: Landmark,
    cw: 'grants',
    defaultPlaceholder: 'Ask Phil about open calls, grantee rooms, or award schedules',
  },
  corporate: {
    kind: 'corporate',
    badgeLabel: 'Corporate CSR',
    Icon: Briefcase,
    cw: 'finances',
    defaultPlaceholder: 'Ask Phil about matching pools, staged matches, or team shift holds',
  },
  donor: {
    kind: 'donor',
    badgeLabel: 'Personal Giving',
    Icon: Heart,
    cw: 'donors',
    defaultPlaceholder: 'Ask Phil about your gifts, tax receipts, or verified hours',
  },
  beneficiary: {
    kind: 'beneficiary',
    badgeLabel: 'Mind Light Pass',
    Icon: CreditCard,
    cw: 'team-chat',
    defaultPlaceholder: 'Ask Phil about your Mind Light Pass balance or enrolled programs',
  },
};

const ROLE_TIER_LABELS: Readonly<Record<StakeholderRoleTier, string>> = {
  owner: 'Owner',
  admin: 'Admin',
  approver: 'Approver',
  member: 'Member',
  observer: 'Observer',
};

export function formatStakeholderRoleTier(tier: StakeholderRoleTier | null | undefined): string {
  return tier ? ROLE_TIER_LABELS[tier] : 'Member';
}

export function getStakeholderHatDescriptor(
  kind: StakeholderPrincipalKind | null | undefined,
): StakeholderHatDescriptor {
  return STAKEHOLDER_HAT_DESCRIPTORS[kind ?? 'nonprofit'];
}

export const CATALOG_ICON_COMPONENTS: Readonly<Record<CatalogIconName, LucideIcon>> = {
  LayoutDashboard,
  DollarSign,
  Heart,
  Layers,
  FileText,
  Users,
  ShieldCheck,
  Calendar,
  Globe,
  Megaphone,
  MessageCircle,
  BarChart3,
  Route,
  Building2,
  Zap,
  KeyRound,
  CreditCard,
  Sparkles,
};

export interface StakeholderRailPill {
  id: string;
  label: string;
  icon: LucideIcon;
  railGroup: 'primary' | 'more';
  railOrder: number;
}

function toRailPill(room: StakeholderRoomDefinition): StakeholderRailPill {
  return {
    id: room.key,
    label: room.label,
    icon: CATALOG_ICON_COMPONENTS[room.iconName],
    railGroup: room.railGroup,
    railOrder: room.railOrder,
  };
}

export function buildStakeholderRailSplit(kind: DashboardStakeholderKind): {
  primary: StakeholderRailPill[];
  more: StakeholderRailPill[];
  all: StakeholderRailPill[];
} {
  const rooms = roomsForStakeholder(kind);
  const all = rooms.map(toRailPill);
  return {
    primary: all.filter((r) => r.railGroup === 'primary'),
    more: all.filter((r) => r.railGroup === 'more'),
    all,
  };
}

export function resolveV8RailCatalog<TPill extends { id: string }>(params: {
  isStakeholderPrincipal: boolean;
  principalKind: StakeholderPrincipalKind | null | undefined;
  allowedTabs?: readonly string[] | null;
  primaryIds: readonly string[];
  navPills: readonly TPill[];
}): { primary: TPill[]; more: TPill[]; all: TPill[] } {
  const { isStakeholderPrincipal, principalKind, allowedTabs, primaryIds, navPills } = params;
  if (isStakeholderPrincipal && isDashboardStakeholderKind(principalKind)) {
    const split = buildStakeholderRailSplit(principalKind);
    return {
      primary: split.primary as unknown as TPill[],
      more: split.more as unknown as TPill[],
      all: split.all as unknown as TPill[],
    };
  }
  const allNp = [...navPills];
  const eligible = allNp.filter(
    (p) =>
      !(p as { hidden?: boolean }).hidden &&
      p.id !== 'discovery-map' &&
      (!allowedTabs || allowedTabs.includes(p.id)),
  );
  const primary = primaryIds
    .map((id) => eligible.find((p) => p.id === id))
    .filter((p): p is TPill => Boolean(p));
  const more = eligible.filter((p) => !primary.includes(p));
  return { primary, more, all: allNp };
}

const ROOM_PROMPT_OVERRIDES: Readonly<Record<string, string>> = {
  fiduciary: 'Ask Phil about restricted cash, runway, or pending board votes',
  packets: 'Ask Phil to summarize this quarter board packet with citations',
  rfps: 'Ask Phil about open calls or invited grantees',
  grantees: 'Ask Phil about grantee milestones or shared financial summaries',
  reports: 'Ask Phil to compare award disbursements across grantees',
  giving: 'Ask Phil about matching rules, gifts, or staged approvals',
  volunteering: 'Ask Phil about held volunteer shifts or verified hours',
  channels: 'Ask Phil about Slack notifications or MCP agent permissions',
};

export function resolveStakeholderPillPlaceholder(
  kind: StakeholderPrincipalKind | null | undefined,
  activeTab: string,
  bridgePlaceholder?: string | null,
): string {
  if (typeof bridgePlaceholder === 'string' && bridgePlaceholder.trim().length > 0) {
    return bridgePlaceholder.trim();
  }
  const rootTab = activeTab.split(':')[0] ?? 'home';
  if (isDashboardStakeholderKind(kind) && ROOM_PROMPT_OVERRIDES[rootTab]) {
    return ROOM_PROMPT_OVERRIDES[rootTab];
  }
  return getStakeholderHatDescriptor(kind).defaultPlaceholder;
}
