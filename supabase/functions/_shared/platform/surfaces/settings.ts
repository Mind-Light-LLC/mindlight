/**
 * Settings surfaces (Edge / Deno runtime).
 *
 * FOUNDER DECISION 2026-07-28: **Settings is not a write surface.** Phil
 * explains it and navigates to it; every action here is level 'none'. That is a
 * deliberate product decision, not a gap waiting to be filled, so each entry
 * carries the honest `reason` Phil says instead.
 *
 * Before this file existed, `settings` reached NO registry that a turn could
 * see: absent from the workspace atlas, absent from the navigate catalog,
 * absent from `PHIL_FEATURE_ACCESS`. Asked "how do I turn on two-factor", Phil
 * answered that the product has no such surface. It ships twelve panels.
 *
 * Panels and their ids mirror `src/features/settings/shell/settingsNavModel.ts`
 * exactly, because the `settings:<panel>` deep-link contract is what makes these
 * ids addressable. Parity is locked by the surface-registry tests.
 *
 * NAVIGABLE since Track A5 (2026-07-28). `DashboardViewManager` already handled
 * `settings` and `settings:<panel>`, and `dispatchDashboardSettingsNavigation`
 * already built exactly that mode key: the only thing stopping Phil was that
 * `settings` is not in `NAV_ITEMS`, so it fell out of the navigate catalog. Both
 * catalogs now derive from this registry, so the two can no longer disagree.
 * The `verification` entry stays non-navigable: it is a pointer that jumps to
 * the Verification workspace, so Phil should send users to that window instead.
 */

import { surface, type PlatformSurface } from '../surfaceTypes.ts';

/** Shared refusal preamble so the voice stays consistent across panels. */
const OWNER = 'This is a setting you change yourself';

export const SETTINGS_SURFACES: readonly PlatformSurface[] = [
  surface('settings', {
    label: 'Settings',
    line: 'Workspace and account settings: your profile, team and permissions, billing, giving payouts, security, integrations, public profile, exports, and Phil AI controls.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [],
  }),

  // ── Account ────────────────────────────────────────────────────────────
  surface('settings:org-profile', {
    label: 'Profile',
    line: 'Your own name, photo, and contact details.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [
      {
        action: 'settings_profile_update',
        level: 'none',
        reason: `${OWNER}. Your personal profile is yours to edit in Settings, Profile.`,
      },
    ],
  }),
  surface('settings:delete-account', {
    label: 'Delete account',
    line: 'Request permanent erasure of your account and its data.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [
      {
        action: 'settings_account_delete',
        level: 'none',
        reason:
          'Account deletion is permanent and only you can request it, in Settings, Delete account.',
      },
    ],
  }),

  // ── Organization ───────────────────────────────────────────────────────
  surface('settings:team-permissions', {
    label: 'Team',
    line: 'Organization-wide roles, permissions, and how far Phil may write without approval.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [
      {
        action: 'settings_role_update',
        level: 'none',
        reason:
          'Changing what someone is allowed to do is an admin decision, made in Settings, Team.',
      },
      {
        action: 'settings_phil_autonomy_set',
        level: 'none',
        reason:
          'How much Phil may write without approval is a governance decision for leadership, set in Settings, Team.',
      },
    ],
    gating: { orgAdminOnly: true },
  }),
  surface('settings:billing', {
    label: 'Billing',
    line: 'Your plan, invoices, and payment method.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [
      {
        action: 'settings_billing_change',
        level: 'none',
        reason: `${OWNER}. Plan and payment changes happen in Settings, Billing.`,
      },
    ],
    gating: { orgAdminOnly: true },
  }),
  surface('settings:giving', {
    label: 'Giving',
    line: 'Where donations are paid out, and the connected payout account behind them.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [
      {
        action: 'settings_payout_configure',
        level: 'none',
        reason:
          'Payout accounts move real funds, so they are configured by an admin in Settings, Giving.',
      },
    ],
    gating: { orgAdminOnly: true },
  }),
  surface('settings:security', {
    label: 'Security',
    line: 'Two-factor authentication and the compliance documents behind the account.',
    visible: true,
    navigable: true,
    read: 'none',
    writes: [
      {
        action: 'settings_security_update',
        level: 'none',
        reason: `${OWNER}. Two-factor and security settings live in Settings, Security.`,
      },
    ],
    gating: { orgAdminOnly: true },
  }),
  surface('settings:verification', {
    label: 'Verification',
    line: 'A pointer: selecting this opens the Verification workspace rather than a settings panel.',
    visible: true,
    navigable: false,
    read: 'scoped',
    writes: [],
    gating: { orgAdminOnly: true },
  }),

  // ── Workspace ──────────────────────────────────────────────────────────
  surface('settings:skills', {
    label: 'Skills',
    line: 'Saved skill recipes for this workspace, and whether each one is active.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [
      {
        action: 'settings_org_skill_toggle',
        level: 'none',
        reason:
          'Turning a saved skill on or off shapes future answers for everyone, so an admin does it in Settings, Skills.',
      },
    ],
    gating: { orgAdminOnly: true },
  }),
  surface('settings:integrations', {
    label: 'Integrations',
    line: 'Connected accounting, donor, and email systems.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [
      {
        action: 'settings_integration_connect',
        level: 'none',
        reason:
          'Connecting an outside system needs your sign-in with that provider, in Settings, Integrations.',
      },
    ],
    gating: { orgAdminOnly: true },
  }),
  surface('settings:public-profile', {
    label: 'Public profile',
    line: "The organization's public-facing profile. The governed editing surface for the same content is the Giving Map workspace.",
    visible: true,
    navigable: true,
    read: 'full',
    writes: [
      // `CanonicalActions.update_organization` permits AI use with confirmation,
      // but Settings is not a write surface by founder decision and the Giving
      // Map is the governed editing surface for this same content.
      {
        action: 'update_organization',
        level: 'none',
        reason:
          "Changing the organization's profile is done in the Giving Map workspace, under Public Profile.",
      },
    ],
    gating: { orgAdminOnly: true },
  }),
  // The id stays so the settings:export-reports deep link keeps resolving; the
  // panel itself retired on 2026-09-23 (T404). Reports are prepared and
  // exported in the Report Studio on Finance > Reporting, and the Settings
  // rail item "Reports" jumps there; Settings keeps only Report standards and
  // the data archive under it. Same shape as settings:public-profile.
  surface('settings:export-reports', {
    label: 'Reports',
    line: 'Reports are prepared and exported in the Report Studio on Finance > Reporting (financials:reports); this link forwards there. Settings holds Report standards and the data archive.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [
      {
        action: 'settings_export_run',
        level: 'none',
        reason: 'Reports export from the Studio drawer on Finance > Reporting, not from Settings.',
      },
    ],
  }),
  surface('settings:phil-ai', {
    label: 'Phil AI',
    line: "Phil's tone, memory policy, and governance controls for this workspace.",
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [],
  }),
];
