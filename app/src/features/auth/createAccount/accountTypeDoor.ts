/**
 * @module features/auth/createAccount/accountTypeDoor
 *
 * Pure descriptors and URL query helpers for `/create-account`:
 * - Preserves legacy 3-door exports (`ACCOUNT_TYPE_DOORS`, `resolveDoorDestination`)
 *   consumed by legacy homepage tests.
 * - Wires the 6-stakeholder entry doors (`nonprofit | board | foundation | corporate |
 *   donor | beneficiary`) and optional `?invite=<token>` directly to `@api`
 *   (`ROLE_DOOR_KINDS`, `ROLE_DOOR_DESCRIPTORS`, `parseRoleDoorQuery`,
 *   `resolveRoleDoorBootstrap`).
 */

import {
  ROLE_DOOR_DESCRIPTORS,
  ROLE_DOOR_KINDS,
  resolveRoleDoorBootstrap,
  type NonNonprofitRoleDoorKind,
  type RoleDoorDescriptor,
  type RoleDoorKind,
  type RoleDoorResolution,
} from '@api';
import type { ParticipationPreset } from './participationPreset';

export {
  ROLE_DOOR_DESCRIPTORS,
  type NonNonprofitRoleDoorKind,
  type RoleDoorDescriptor,
  type RoleDoorKind,
  type RoleDoorResolution,
};

export type AccountTypeDoor = 'donor' | 'funder' | 'nonprofit';

export type AccountTypeDoorIconKey = 'heart' | 'landmark' | 'building';

export interface AccountTypeDoorMeta {
  door: AccountTypeDoor;
  title: string;
  blurb: string;
  cta: string;
  iconKey: AccountTypeDoorIconKey;
}

export const ACCOUNT_TYPE_DOORS: readonly AccountTypeDoorMeta[] = [
  {
    door: 'donor',
    title: 'I want to give',
    blurb: 'Support causes you care about and follow the impact of your giving.',
    cta: 'Continue as a donor',
    iconKey: 'heart',
  },
  {
    door: 'funder',
    title: 'We fund and grant',
    blurb: 'An institution that pools resources and oversees giving across a fund.',
    cta: 'Continue as a funder',
    iconKey: 'landmark',
  },
  {
    door: 'nonprofit',
    title: 'We are a nonprofit',
    blurb: 'Claim your organization, open your workspace, and tell your story.',
    cta: 'Continue as a nonprofit',
    iconKey: 'building',
  },
] as const;

const DOOR_SET = new Set<AccountTypeDoor>(['donor', 'funder', 'nonprofit']);

export function isAccountTypeDoor(value: unknown): value is AccountTypeDoor {
  return typeof value === 'string' && DOOR_SET.has(value as AccountTypeDoor);
}

export function getAccountTypeDoorMeta(door: AccountTypeDoor): AccountTypeDoorMeta {
  const meta = ACCOUNT_TYPE_DOORS.find((entry) => entry.door === door);
  if (!meta) {
    throw new Error(`Unknown account type door: ${door}`);
  }
  return meta;
}

export function resolveDoorDestination(door: AccountTypeDoor): string | null {
  switch (door) {
    case 'donor':
      return '/map';
    case 'funder':
      return '/funder';
    case 'nonprofit':
      return null;
    default: {
      const exhaustive: never = door;
      return exhaustive;
    }
  }
}

export function doorToAccountIntent(door: AccountTypeDoor): AccountTypeDoor {
  return door;
}

export type StakeholderDoorIconName =
  'Building2' | 'ShieldCheck' | 'Landmark' | 'Briefcase' | 'Heart' | 'CreditCard';

export const STAKEHOLDER_DOOR_ICONS: Readonly<Record<RoleDoorKind, StakeholderDoorIconName>> = {
  nonprofit: 'Building2',
  board: 'ShieldCheck',
  foundation: 'Landmark',
  corporate: 'Briefcase',
  donor: 'Heart',
  beneficiary: 'CreditCard',
};

export interface StakeholderRoleDoorOption {
  door: RoleDoorKind;
  iconName: StakeholderDoorIconName;
  descriptor: RoleDoorDescriptor;
  displayNameLabel: string;
  displayNamePlaceholder: string;
}

const DISPLAY_FIELD_COPY: Readonly<Record<RoleDoorKind, { label: string; placeholder: string }>> = {
  nonprofit: {
    label: 'Nonprofit organization name',
    placeholder: 'Narika Community Support',
  },
  board: {
    label: 'Your name or fiduciary board profile',
    placeholder: 'Maya Lin, Board Treasurer',
  },
  foundation: {
    label: 'Foundation or grantmaking fund name',
    placeholder: 'East Bay Resilience Foundation',
  },
  corporate: {
    label: 'Company or social impact team name',
    placeholder: 'Pacific Coast Labs Impact',
  },
  donor: {
    label: 'Your name or household giving ledger',
    placeholder: 'The Patel Family Ledger',
  },
  beneficiary: {
    label: 'Your name or preferred label',
    placeholder: 'Community Support Profile',
  },
};

export const STAKEHOLDER_ROLE_DOORS: readonly StakeholderRoleDoorOption[] = ROLE_DOOR_KINDS.map(
  (door) => ({
    door,
    iconName: STAKEHOLDER_DOOR_ICONS[door],
    descriptor: ROLE_DOOR_DESCRIPTORS[door],
    displayNameLabel: DISPLAY_FIELD_COPY[door].label,
    displayNamePlaceholder: DISPLAY_FIELD_COPY[door].placeholder,
  }),
);

export function getStakeholderRoleDoorOption(door: RoleDoorKind): StakeholderRoleDoorOption {
  const found = STAKEHOLDER_ROLE_DOORS.find((entry) => entry.door === door);
  return found ?? STAKEHOLDER_ROLE_DOORS[0];
}

export function isFastOnboardingStakeholderDoor(
  door: RoleDoorKind,
): door is NonNonprofitRoleDoorKind {
  return door !== 'nonprofit';
}

export function parseCreateAccountSearch(searchParams: URLSearchParams): RoleDoorResolution {
  const inviteRaw = searchParams.get('invite') ?? searchParams.get('token') ?? null;
  return resolveRoleDoorBootstrap({
    typeParam: searchParams,
    inviteToken: inviteRaw,
  });
}

/**
 * True when the link already says who the person is (`?type=`, `?invite=`, ...),
 * so the page skips Phil's relationship question and opens that door directly.
 */
export function hasExplicitDoor(searchParams: URLSearchParams): boolean {
  return ['type', 'door', 'role', 'invite', 'token'].some(
    (key) => (searchParams.get(key) ?? '').trim() !== '',
  );
}

export function buildCreateAccountSearchString(params: {
  door: RoleDoorKind;
  inviteToken?: string | null;
  participation?: ParticipationPreset | null;
}): string {
  const next = new URLSearchParams();
  next.set('type', params.door);
  const cleanInvite = params.inviteToken?.trim() ?? '';
  if (cleanInvite) {
    next.set('invite', cleanInvite);
  }
  if (params.participation) {
    next.set('as', params.participation);
  }
  return `?${next.toString()}`;
}
