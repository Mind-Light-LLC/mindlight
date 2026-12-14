# features/skills

The slash-skill command palette: the workspace command surface.

A global, searchable command palette opened by `/` or cmd+k. It lists the
workspace skills (capabilities) the current user can run, grouped by domain
(Programs, Finances, Development, Events, Discovery, and any others the manifest
exposes), each with a label, a short description, and a risk indicator on write
skills. It is the discoverable power-user path; the conversational path (telling
Phil what you want) is unchanged.

## Import surface

Import only via the barrel `@/features/skills`. No deep imports.

```tsx
import { SkillPalette } from '@/features/skills';

<SkillPalette nonprofitId={nonprofitId} userId={userId} />;
```

`SkillPalette` mounts itself globally inside the workspace shell and listens for
the `/` and cmd+k triggers; there is no launcher button to render.

## Where the skill list comes from

The list is DERIVED, never hardcoded. The source of truth is the world-model
capability registry (`supabase/functions/_shared/world-model/registry/`). The
manifest generator (`scripts/tools/generate-phil-manifest.ts`) emits a client
mirror, `PHIL_CAPABILITY_CATALOG`, into its own module,
`src/features/phil/runtime/philCapabilityCatalog.generated.ts`. The palette
reads it through `usePhilCapabilityCatalog` from the `@/features/phil` barrel,
which loads it on demand so it stays out of the shared eager chunk; the lists
are empty with `loading: true` until it arrives. New registry skills appear in
the palette after `npm run phil:manifest`.

The palette filters that catalog to `scope: workspace` and the user's plan
(via `useWorkspace().meetsTierRequirement`), then groups by domain.

## How invocation is wired

`runtime/skillInvocation.ts` is thin and reuses existing primitives. It does NOT
reimplement governance.

- Read skill: routes to the relevant workspace tab via
  `dispatchDashboardTabNavigation` (from the Phil barrel), or hands off to Phil
  with a seeded prompt via the `open-phil` event when there is no matching view.
- Write skill: drafts a `phil_work_items` approval through
  `assistantActions.execute` (from `@api`) with no `executeImmediately` /
  `skipApproval`, so the write is governed. Writes with no `assistantActions`
  action are routed to Phil to gather inputs and route through the gate.

## Layout

- `SkillPalette.tsx` palette dialog (reuses the shared `@components/ui` `Modal`).
- `components/` search row, domain group, item row, risk badge.
- `hooks/useSkillCatalog.ts` reads + filters + groups the manifest catalog.
- `hooks/useSkillPaletteController.ts` open/close + `/` / cmd+k triggers + nav.
- `runtime/skillCatalogModel.ts` pure filter/group/search helpers (unit-tested).
- `runtime/skillInvocation.ts` read vs write routing (unit-tested).

## Constraints

- No `any`; explicit component `Props`.
- `@styles/tokens` for aesthetics. Do NOT import the discovery map glass system.
- Accessible: `/` + cmd+k open, Escape closes, arrow-key nav, focus trap and
  return focus (via `Modal`), combobox/listbox semantics, AA contrast,
  reduced-motion honored.
- Components stay under the 400-line modularity cap.
- No PII: the palette lists skills, not data rows.
