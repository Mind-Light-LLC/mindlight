---
surface: feature-flags
purpose: Keep new work hidden from an organization until it is turned on for them, one organization at a time.
# Not a screen of its own. It decides whether an operator's screen shows a piece
# of new work, so operators are the people it changes things for.
audience: operator
status: shipped
authority: >-
  Read: org_feature_flags_select_member, an active nonprofit_team or nonprofit_admins
  seat, the organization's owner, or a platform admin, with deleted rows hidden; the
  browser holds SELECT and nothing else. Change: public.set_org_feature_flag and
  public.retire_org_feature_flag, SECURITY DEFINER, refuse anyone but a platform admin
  (_internal.is_platform_admin()). Verified on production by object 2026-11-10.
  Turning a red-tier flag on for a customer organization is Dishant's call, a human
  control the database does not enforce (D-2026-10-06a).
reads:
  - '@api/domains/orgFeatureFlags'
  - 'public.org_feature_flags (flag_key, enabled)'
writes: []
upstream: []
downstream: [design-previews, donors, financials, grants, home, programs]
information_budget:
  primary: Whether one flag is on for one organization, using each flag's default state with per-org overrides in public.org_feature_flags (missing organization or a failed read resolves every flag off).
  secondary: []
  deferred:
    - The registry in registry.ts, with every flag's owner, default state, rollout ring, red tier, date added and remove-by date
    - The Edge mirror in supabase/functions/_shared/orgFeatureFlags/, held in step by registry.test.ts
proven_by:
  - 'src/features/feature-flags/hooks/useOrgFeatureFlags.test.tsx'
  - 'src/features/feature-flags/registry.test.ts'
  - 'src/features/feature-flags/rolloutRings.test.ts'
  - 'src/contexts/workspaceDarkCapabilities.test.ts'
  - 'src/contexts/WorkspaceContext.test.tsx'
  - 'supabase/tests/orgFeatureFlags.test.sql'
  - 'supabase/functions/tests/orgFeatureFlags.test.ts'
---

# feature-flags

Per-organization feature flags, progressive rollout rings, and kill switches (D-2026-10-06a, "deploy is not release").

- `registry.ts` (with `darkFlags.ts` and `apiFlags.ts`) is the one list of flags that exist: key,
  owner, description, `defaultEnabled`, `rolloutRing` (`ring_0` | `ring_1` | `ring_2`), optional
  `explicitOnly`, red tier, and `removeBy` date. Workspace rollout flags (`rolloutRing: 'ring_2'`)
  default on, while `phil.training_consent` (`explicitOnly: true`), four-room surfaces, and
  workspace dark capabilities (`rolloutRing: 'ring_0'`) stay off for customer resolution until
  turned on for an organization.
- `rolloutRings.ts` defines `RolloutRing` (`ring_0`, `ring_1`, `ring_2`), `classifyOrgRolloutRing`,
  `defaultFlagStateForRing`, and `resolveOrgFeatureFlagsForRing` so progressive sandbox, canary,
  and customer cohorts resolve deterministically while always honoring explicit `enabled = false`
  kill switches and keeping `explicitOnly` consent flags opt-in.
- `hooks/useOrgFeatureFlags.ts` reads `public.org_feature_flags` through
  `@api/domains/orgFeatureFlags`, honors explicit boolean overrides (`enabled = false` kill
  switches and `enabled = true` per-org rollouts), exposes `getOverride` so `WorkspaceContext`
  can compose per-org overrides over profile/team capabilities (`isOrgFlagEnabled`), and
  resolves every flag off when there is no organization or when the read fails.
- The Edge mirror lives in `supabase/functions/_shared/orgFeatureFlags/` (`readOrgFeatureFlags`
  and `readOrgFeatureFlagsForRing`); `registry.test.ts` fails when it drifts from this registry.

```tsx
import { useOrgFeatureFlag } from '@features/feature-flags';
import { useWorkspace } from '@contexts/WorkspaceContext';

const { dashboardNonprofitId, permissions } = useWorkspace();
const taskBankOn = useOrgFeatureFlag('tasks.task_bank', dashboardNonprofitId);
if (!taskBankOn || !permissions.canViewDashboard) return null; // flag AND permission
```

How to add, ship dark, advance across rollout rings, flip, and remove a flag:
[docs/engineering/FEATURE_FLAGS.md](../../../docs/engineering/FEATURE_FLAGS.md).
