# Feature Modules

> **Pattern:** Co-location by feature
> Each feature owns its UI, hooks, API helpers used by that surface, and tests in one folder. **Import only from each feature's `index.ts`** (`@features/<name>`).

## Active features

| Feature                 | Path                                             | Notes                                           |
| ----------------------- | ------------------------------------------------ | ----------------------------------------------- |
| **Phil**                | [`phil/`](./phil/)                               | v3 aware agent UI, runtime, sidebar             |
| **Grants**              | [`grants/`](./grants/)                           | v2 workspace (Paper and Ink), discovery, writer |
| **Map**                 | [`map/`](./map/)                                 | 3D Discovery Map, profiles, density tiers       |
| **Home**                | [`home/`](./home/)                               | Converged workspace landing (inbox, Phil brief) |
| **Dashboard**           | [`dashboard/`](./dashboard/)                     | Authenticated workspace shell                   |
| **Team**                | [`team/`](./team/)                               | Directory, invites, roles, member tasks         |
| **Settings**            | [`settings/`](./settings/)                       | Workspace settings + billing tab surface        |
| **Auth**                | [`auth/`](./auth/)                               | Login, signup, guards, staff sign-in            |
| **Billing**             | [`billing/`](./billing/)                         | Standalone billing routes (donor/org/staff)     |
| **Campaigns**           | [`campaigns/`](./campaigns/)                     | Campaigns, pledges, case builder                |
| **Programs**            | [`programs/`](./programs/)                       | Program wizard, beneficiaries                   |
| **Events**              | [`events/`](./events/)                           | Events, ticketing tabs                          |
| **Financials**          | [`financials/`](./financials/)                   | Financials dashboard + integrations             |
| **Donors**              | [`donors/`](./donors/)                           | Donor CRM                                       |
| **Donor Hub**           | [`donor-hub/`](./donor-hub/)                     | Donor-side workspace                            |
| **Funder**              | [`funder/`](./funder/)                           | Funder workspace                                |
| **Volunteers**          | [`volunteers/`](./volunteers/)                   | Volunteer management                            |
| **Marketing**           | [`marketing/`](./marketing/)                     | Marketing workspace views                       |
| **Discovery Public**    | [`discovery-public/`](./discovery-public/)       | Public nonprofit profiles + transparency        |
| **Mission Ledger**      | [`mission-ledger/`](./mission-ledger/)           | Mission identity editing                        |
| **Verification**        | [`verification/`](./verification/)               | Org verification flow                           |
| **Onboarding**          | [`nonprofit-intake/`](./nonprofit-intake/)       | Claim flow, website import                      |
| **Admin Telemetry**     | [`admin-telemetry/`](./admin-telemetry/)         | Admin metrics and monitoring                    |
| **Skills**              | [`skills/`](./skills/)                           | Phil skills UI                                  |
| **Voice**               | [`voice/`](./voice/)                             | Voice playback                                  |
| **Trail**               | [`trail/`](./trail/)                             | Activity trail                                  |
| **i18n**                | [`language-switcher/`](./language-switcher/)     | Locale foundation                               |
| **Content Translation** | [`content-translation/`](./content-translation/) | Content translation                             |
| **Intelligence**        | [`intelligence/`](./intelligence/)               | Public marketing surfaces for AI features       |
| **Showcase**            | [`showcase/`](./showcase/)                       | Showcase surfaces                               |
| **Press**               | [`press/`](./press/)                             | Press page                                      |
| **Use Cases**           | [`use-cases/`](./use-cases/)                     | Use cases marketing                             |
| **Overview**            | [`overview/`](./overview/)                       | Dashboard overview widgets (legacy, see Home)   |

Shared contexts (`AuthContext`, etc.) stay in `src/contexts/`. Cross-cutting API orchestration remains in `src/api/domains/` where it serves multiple apps; feature-specific callers live next to the feature.

## How to add a feature

```bash
mkdir -p src/features/my-feature/components
```

### Layout

```
src/features/my-feature/
  index.ts           <- public barrel (required)
  README.md          <- what it owns + data flow (recommended)
  MyFeatureView.tsx  <- thin orchestrator or entry
  hooks/
  components/
  *.test.tsx
```

### Rules

1. **`index.ts` is the only entry point** -- use `import { X } from '@features/my-feature'`, never `@features/my-feature/...`.
2. **Co-locate** tests, hooks, and feature-specific constants with the feature.
3. **Shared primitives** live in `src/components/ui/` or `src/lib/`, not in the feature.

### Template `index.ts`

```ts
/**
 * @module features/my-feature
 */
export { default as MyFeatureView } from './MyFeatureView';
export { useMyFeature } from './hooks/useMyFeature';
```

### Imports elsewhere

```tsx
// Good
import { GrantsView } from '@features/grants';

// Bad (ESLint blocks deep `@features/*/*` imports)
import GrantCard from '@features/grants/components/GrantCard';
```

### Barrel cycles

If a feature's main view imports a shared shell component that needs a small piece of the same feature, import that **leaf module** via `@/features/<name>/...` (not `@features/<name>`) and document why -- see `SemanticSearch` + `ScoutAddButton`.
