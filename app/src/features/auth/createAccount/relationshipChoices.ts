/**
 * @module features/auth/createAccount/relationshipChoices
 *
 * The answers to "What's your relationship to nonprofits?". Each answer maps to
 * one of the six existing role doors, so no new principal kind (and no
 * migration) is needed: "I volunteer" is the donor door with volunteer already
 * ticked, because that door is the giving-and-volunteering ledger.
 */

import type { RoleDoorKind, StakeholderDoorIconName } from './accountTypeDoor';
import type { ParticipationPreset } from './participationPreset';

export type RelationshipKey =
  'give' | 'volunteer' | 'receive' | 'nonprofit' | 'foundation' | 'company' | 'board';

export type RelationshipIconName = StakeholderDoorIconName | 'Users';

export type RelationshipGroup = 'person' | 'organization';

export interface RelationshipChoice {
  key: RelationshipKey;
  group: RelationshipGroup;
  door: RoleDoorKind;
  participation: ParticipationPreset | null;
  iconName: RelationshipIconName;
  title: string;
  blurb: string;
}

export const RELATIONSHIP_CHOICES: readonly RelationshipChoice[] = [
  {
    key: 'give',
    group: 'person',
    door: 'donor',
    participation: 'give',
    iconName: 'Heart',
    title: 'I give',
    blurb: 'Gifts, tax receipts, and what your giving did.',
  },
  {
    key: 'volunteer',
    group: 'person',
    door: 'donor',
    participation: 'volunteer',
    iconName: 'Users',
    title: 'I volunteer',
    blurb: 'Shifts, hours that count, and certificates.',
  },
  {
    key: 'receive',
    group: 'person',
    door: 'beneficiary',
    participation: null,
    iconName: 'CreditCard',
    title: 'I receive support',
    blurb: 'Find local programs, services, and community support in one private place.',
  },
  {
    key: 'nonprofit',
    group: 'organization',
    door: 'nonprofit',
    participation: null,
    iconName: 'Building2',
    title: 'I run or work at a nonprofit',
    blurb: 'Claim your organization and open its workspace.',
  },
  {
    key: 'foundation',
    group: 'organization',
    door: 'foundation',
    participation: null,
    iconName: 'Landmark',
    title: 'We fund and grant',
    blurb: 'A foundation or fund that gives to others.',
  },
  {
    key: 'company',
    group: 'organization',
    door: 'corporate',
    participation: null,
    iconName: 'Briefcase',
    title: 'I represent a company',
    blurb: 'Matching gifts, team volunteering, and impact reporting.',
  },
  {
    key: 'board',
    group: 'organization',
    door: 'board',
    participation: null,
    iconName: 'ShieldCheck',
    title: 'I serve on a board',
    blurb: 'Board packets, reserves, and approvals in one place.',
  },
];

export const RELATIONSHIP_GROUP_LABELS: Readonly<Record<RelationshipGroup, string>> = {
  person: 'As an individual',
  organization: 'For an organization',
};
