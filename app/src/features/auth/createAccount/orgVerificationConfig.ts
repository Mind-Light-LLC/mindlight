import type { RoleDoorKind } from './accountTypeDoor';

export type OrgRoleDoorKind = Extract<
  RoleDoorKind,
  'nonprofit' | 'foundation' | 'corporate' | 'board'
>;

export function isOrgVerificationDoor(door: RoleDoorKind): door is OrgRoleDoorKind {
  return door === 'nonprofit' || door === 'foundation' || door === 'corporate' || door === 'board';
}

export interface OrgVerificationDoorConfig {
  heading: string;
  summary: string;
  nameLabel: string;
  namePlaceholder: string;
  showEin: boolean;
  showOrgSearch: boolean;
  showCorporateDetails: boolean;
  showInviteToken: boolean;
  positions: readonly string[];
}

export const COMPANY_SIZE_OPTIONS: readonly string[] = [
  '1-50 employees',
  '51-250 employees',
  '251-1,000 employees',
  '1,000+ employees',
];

export const ORG_VERIFICATION_CONFIG: Readonly<Record<OrgRoleDoorKind, OrgVerificationDoorConfig>> =
  {
    nonprofit: {
      heading: 'What we found about your nonprofit',
      summary:
        'Review and edit your nonprofit details, address, and position before opening your workspace.',
      nameLabel: 'Nonprofit organization',
      namePlaceholder: 'Narika Community Support',
      showEin: true,
      showOrgSearch: true,
      showCorporateDetails: false,
      showInviteToken: false,
      positions: [
        'Executive Director / CEO',
        'Director of Development / Grants',
        'Program Director / Case Lead',
        'Finance / Operations Lead',
        'Board Member / Officer',
        'Volunteer Coordinator',
        'Staff / Authorized Representative',
      ],
    },
    foundation: {
      heading: 'What we found about your foundation',
      summary:
        'Review and edit your foundation details, address, and position before opening your grantmaking workspace.',
      nameLabel: 'Foundation or grantmaking fund',
      namePlaceholder: 'East Bay Resilience Foundation',
      showEin: true,
      showOrgSearch: true,
      showCorporateDetails: false,
      showInviteToken: true,
      positions: [
        'Executive Director / President',
        'Program Officer',
        'Grants Manager',
        'Trustee / Board Member',
        'Operations / Finance Lead',
        'Advisor / Consultant',
      ],
    },
    corporate: {
      heading: 'Tell us about your company and impact program',
      summary:
        'Confirm what we found from your work email and fill in your company details and position before opening your workspace.',
      nameLabel: 'Company or social impact team name',
      namePlaceholder: 'Pacific Coast Labs Impact',
      showEin: false,
      showOrgSearch: false,
      showCorporateDetails: true,
      showInviteToken: true,
      positions: [
        'Head of CSR / Social Impact',
        'ESG / Sustainability Lead',
        'Community Relations Manager',
        'HR / Employee Giving Lead',
        'Executive Sponsor / Officer',
        'Program Coordinator',
      ],
    },
    board: {
      heading: 'What we found about your board seat',
      summary:
        'Confirm the nonprofit you serve on, its address, and your board position before opening your board room.',
      nameLabel: 'Nonprofit organization',
      namePlaceholder: 'Narika Community Support',
      showEin: true,
      showOrgSearch: true,
      showCorporateDetails: false,
      showInviteToken: true,
      positions: [
        'Board Chair / President',
        'Board Treasurer',
        'Board Secretary',
        'Committee Chair',
        'Board Member / Trustee',
        'Advisory Board Member',
      ],
    },
  };
