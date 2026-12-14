---
surface: enterprise-identity-settings
purpose: Let an authorized organization administrator establish and enforce enterprise sign-in for a verified email domain.
audience: operator
status: stub
authority: public.can_manage_org_sso(nonprofit_id) for every configuration read and write; provider registration is server-only.
reads:
  - '@api/domains/enterpriseIdentity'
  - 'public.org_sso_domains'
writes:
  - 'supabase/functions/enterprise-identity'
upstream:
  [
    developers,
    feature-flags,
    financials,
    marketing,
    phil,
    public-giving,
    skills,
    team,
    verification,
  ]
downstream: [auth]
information_budget:
  primary: Enterprise sign-in readiness and the single next action required to make it ready.
  secondary:
    - Verified email domain and DNS TXT record
    - Identity provider and least-privileged default role
    - Enforcement state and administrator approval receipt
  deferred:
    - Raw SAML metadata and certificates
    - Provider registration diagnostics
    - Historical security events
proven_by:
  - 'src/features/settings/security/EnterpriseIdentitySettings.test.tsx'
  - 'supabase/functions/tests/enterprise-identity.test.ts'
  - 'npm run security:posture'
---

# Settings

The workspace settings hub: organization profile, billing, security, Phil AI preferences, notifications, exports, and per-user profile management.

## Entry points

- `SettingsView.tsx` (route: dashboard tab `settings`, with deep-linked panels via `settings:<panel>`)
- `BillingView.tsx` (billing panel, also re-exported for the standalone billing surface)

## Internal structure

- Top-level panels colocated with `SettingsView`: `OrganizationProfile`, `PhilAISettings`, `SecurityCompliance`, `HelpSupportView`, `MyProfileSection`, `DiscoveryTagsSection`, `AuditLogViewer`, plus `orgSettingsPanels.ts` for admin-only gating.
- `components/`: `MyProfile*` subviews and MFA enrollment surfaces; nested helpers under `components/phil-ai/` and `components/settingsUi/`. Reports are prepared and exported in the Report Studio on Finance > Reporting (T404, 2026-09-22); the retired `ExportReportsView` and `components/reports/` are gone, and the `settings:export-reports` deep link forwards there via `REHOMED_PANELS`.
- `hooks/`: `useMyProfileSection` and related panel state hooks.

## Imports

Use the barrel: `import { X } from '@features/settings'`. Do not import deeper than the feature root from other features.
