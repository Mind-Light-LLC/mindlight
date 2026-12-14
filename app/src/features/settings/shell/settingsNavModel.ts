import {
  Building2,
  User,
  Users,
  CreditCard,
  KeyRound,
  ShieldCheck,
  Zap,
  Sparkles,
  LifeBuoy,
  type LucideIcon,
} from 'lucide-react';
import {
  getStakeholderSettingsNavGroups,
  type RoleDoorKind,
  type SettingsLucideIconName,
} from '@api';

/**
 * Left-rail navigation model for the Settings shell.
 *
 * `panel` values match the existing `SettingsView` `activePanel` ids so the
 * `settings:<panel>` deep-link contract keeps working unchanged.
 */
export type SettingsNavItem = {
  panel: string;
  label: string;
  icon: LucideIcon;
  /** Org-wide control: disabled for members without manage rights. */
  adminOnly: boolean;
  /** When set, selecting this item switches the dashboard tab instead of opening a settings panel. */
  jumpsToTab?: string;
  /** Trailing note shown on a jump row. */
  badge?: string;
};

export type SettingsNavGroup = {
  label: string;
  items: SettingsNavItem[];
};

const STAKEHOLDER_SETTINGS_ICONS: Readonly<Record<SettingsLucideIconName, LucideIcon>> = {
  Building2,
  User,
  Users,
  Zap,
  KeyRound,
  CreditCard,
  ShieldCheck,
  Sparkles,
  LifeBuoy,
};

export const SETTINGS_NAV_GROUPS: SettingsNavGroup[] = [
  {
    label: 'You',
    items: [{ panel: 'org-profile', label: 'My profile', icon: User, adminOnly: false }],
  },
  {
    label: 'Organization',
    items: [
      {
        panel: 'organization-profile',
        label: 'Organization',
        icon: Building2,
        adminOnly: true,
      },
      {
        panel: 'team-permissions',
        label: 'Team',
        icon: Users,
        adminOnly: true,
      },
      {
        panel: 'vault',
        label: 'Vault',
        icon: KeyRound,
        adminOnly: false,
      },
      {
        panel: 'billing',
        label: 'Billing',
        icon: CreditCard,
        adminOnly: true,
      },
      { panel: 'security', label: 'Security', icon: ShieldCheck, adminOnly: false },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { panel: 'phil-ai', label: 'Phil', icon: Sparkles, adminOnly: false },
      { panel: 'support', label: 'Help', icon: LifeBuoy, adminOnly: false },
    ],
  },
];

export function getSettingsNavGroupsForStakeholder(
  principalKind: RoleDoorKind | null | undefined,
): SettingsNavGroup[] {
  if (!principalKind || principalKind === 'nonprofit') {
    return SETTINGS_NAV_GROUPS;
  }
  const descriptors = getStakeholderSettingsNavGroups(principalKind);
  const mapped: SettingsNavGroup[] = descriptors.map((group) => ({
    label: group.groupTitle,
    items: group.items.map((item) => ({
      panel: item.panel,
      label: item.label,
      icon: STAKEHOLDER_SETTINGS_ICONS[item.iconName] ?? Building2,
      adminOnly: item.adminOnly,
    })),
  }));
  return [
    ...mapped,
    {
      label: 'Support',
      items: [{ panel: 'support', label: 'Help', icon: LifeBuoy, adminOnly: false }],
    },
  ];
}

export function defaultSettingsPanelForStakeholder(
  principalKind: RoleDoorKind | null | undefined,
): string {
  if (!principalKind || principalKind === 'nonprofit') return 'org-profile';
  const groups = getStakeholderSettingsNavGroups(principalKind);
  return groups[0]?.items[0]?.panel ?? 'org-profile';
}

export function isStakeholderSettingsPanelAdminOnly(
  principalKind: RoleDoorKind | null | undefined,
  panel: string | null | undefined,
): boolean {
  if (!principalKind || principalKind === 'nonprofit' || !panel) return false;
  const groups = getStakeholderSettingsNavGroups(principalKind);
  for (const group of groups) {
    for (const item of group.items) {
      if (item.panel === panel) return item.adminOnly;
    }
  }
  return false;
}
