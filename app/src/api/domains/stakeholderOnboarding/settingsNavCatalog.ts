/**
 * @module api/domains/stakeholderOnboarding/settingsNavCatalog
 *
 * Pure Settings navigation group descriptors inside the `settings:<panel>` modal
 * contract for all 6 Mind Light stakeholder kinds.
 */

import type {
  RoleDoorKind,
  SettingsLucideIconName,
  SettingsModalPanelId,
  StakeholderSettingsGroupDescriptor,
  StakeholderSettingsItemDescriptor,
} from './types';

const VALID_PANELS = new Set<SettingsModalPanelId>([
  'org-profile',
  'organization-profile',
  'team-permissions',
  'integrations',
  'vault',
  'billing',
  'security',
  'phil-ai',
  'support',
]);

type CopySpec = readonly [
  label: string,
  description: string,
  adminOnly: boolean,
  panel?: SettingsModalPanelId,
];

const PROFILE_COPY: Record<RoleDoorKind, CopySpec> = {
  nonprofit: [
    'Organization Profile',
    'EIN, mission assertions, California registry standing, and public profile.',
    true,
    'organization-profile',
  ],
  board: [
    'Board Charter & Fiduciary Seat',
    'Fiduciary title, committee charter notes, and conflict-of-interest attestations.',
    false,
    'organization-profile',
  ],
  foundation: [
    'Foundation Charter & Program Areas',
    'Grantmaker charter, geographic focus, and Grantee Room defaults.',
    true,
    'organization-profile',
  ],
  corporate: [
    'Corporate CSR Profile',
    'Company social impact profile, verified work domain, and employee giving banner.',
    true,
    'organization-profile',
  ],
  donor: [
    'Donor & Household Profile',
    'Tax receipt legal name, household attribution, and communication consent.',
    false,
    'org-profile',
  ],
  beneficiary: [
    'Pass Holder Profile (Zero-PII)',
    'Display alias and language preferences with zero residential address or SSN stored.',
    false,
    'org-profile',
  ],
};

const RULES_COPY: Record<RoleDoorKind, CopySpec> = {
  nonprofit: [
    'Workspace Plan & Approval Limits',
    'Manage Plus or Pro plan capacity and named human approval thresholds.',
    true,
  ],
  board: [
    'Fiduciary Review Thresholds',
    'Configure restricted-fund and audit thresholds requiring board sign-off.',
    false,
  ],
  foundation: [
    'RFP & Grant Award Rules',
    'Set award bounds, California AB 488 eligibility checks, and reporting cadence.',
    true,
  ],
  corporate: [
    'Employee Matching & Volunteer Grant Rules',
    'Set annual CSR pool, match ratio, per-employee caps, and AB 488 verification.',
    true,
  ],
  donor: [
    'Recurring Giving & Match Preferences',
    'Manage monthly gift schedules, fee coverage, and employer match prompts.',
    false,
  ],
  beneficiary: [
    'Allowance Guardrails',
    'Inspect active grocery, transit, and utility MCC guardrails on your pass.',
    false,
  ],
};

export function toSettingsDeepLink(
  panel: SettingsModalPanelId,
): `settings:${SettingsModalPanelId}` {
  return `settings:${panel}`;
}

export function parseSettingsDeepLink(
  value: string | null | undefined,
): SettingsModalPanelId | null {
  if (!value || !value.startsWith('settings:')) return null;
  const panel = value.slice('settings:'.length).trim() as SettingsModalPanelId;
  return VALID_PANELS.has(panel) ? panel : null;
}

function navItem(
  panel: SettingsModalPanelId,
  label: string,
  description: string,
  iconName: SettingsLucideIconName,
  adminOnly: boolean,
): StakeholderSettingsItemDescriptor {
  return { panel, deepLink: toSettingsDeepLink(panel), label, description, iconName, adminOnly };
}

export function getStakeholderSettingsNavGroups(
  kind: RoleDoorKind,
): StakeholderSettingsGroupDescriptor[] {
  const [profLabel, profDesc, profAdmin, profPanel = 'organization-profile'] = PROFILE_COPY[kind];
  const [rulesLabel, rulesDesc, rulesAdmin] = RULES_COPY[kind];
  const isOrgTier = kind === 'nonprofit' || kind === 'foundation' || kind === 'corporate';
  const profIcon: SettingsLucideIconName =
    kind === 'donor' || kind === 'beneficiary' ? 'User' : 'Building2';
  const passLabel =
    kind === 'beneficiary'
      ? 'Mind Light Pass Card & MCC Categories'
      : 'Pass Sponsorship & Disbursement Vault';

  return [
    {
      groupKey: 'organization_charter_csr',
      groupTitle: 'Organization / Charter / CSR Profile',
      stakeholderKind: kind,
      items: [navItem(profPanel, profLabel, profDesc, profIcon, profAdmin)],
    },
    {
      groupKey: 'people_multi_hat',
      groupTitle: 'People & Multi-Hat Memberships',
      stakeholderKind: kind,
      items: [
        navItem(
          'team-permissions',
          'Seats & Multi-Hat Memberships',
          'Manage principal seats, role tiers, and switch across board or org hats.',
          'Users',
          isOrgTier,
        ),
      ],
    },
    {
      groupKey: 'channels_slack_mcp',
      groupTitle: 'Channels, Slack & MCP Scopes',
      stakeholderKind: kind,
      items: [
        navItem(
          'integrations',
          'Slack & Bilateral Connectors',
          'Connect Slack channels, catalog pipes, and bilateral notification feeds.',
          'Zap',
          false,
        ),
        navItem(
          'phil-ai',
          'Phil Authority & MCP Scopes',
          'Configure Suggest, Approve, or Auto posture and opt-in external MCP scopes.',
          'Sparkles',
          false,
        ),
      ],
    },
    {
      groupKey: 'matching_grant_giving_rules',
      groupTitle: 'Matching / Grant / Giving Rules',
      stakeholderKind: kind,
      items: [navItem('billing', rulesLabel, rulesDesc, 'CreditCard', rulesAdmin)],
    },
    {
      groupKey: 'pass_disbursements',
      groupTitle: 'Mind Light Pass & Disbursements',
      stakeholderKind: kind,
      items: [
        navItem(
          'vault',
          passLabel,
          'MCC-bounded grocery, transit, and utility pass allowances and disbursement rails.',
          'KeyRound',
          false,
        ),
      ],
    },
    {
      groupKey: 'audit_provenance_privacy',
      groupTitle: 'Audit, Provenance & Privacy',
      stakeholderKind: kind,
      items: [
        navItem(
          'security',
          'Audit Trail, Bilateral Grants & Privacy',
          'Inspect immutable provenance logs, revoke bilateral workspace grants, or export records.',
          'ShieldCheck',
          false,
        ),
      ],
    },
  ];
}
