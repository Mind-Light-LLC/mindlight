# features/admin-telemetry

Admin-only telemetry surfaces for the Mind Light app. Currently scoped to one
view: Phil LLM health.

## Public surface

Imported from `@/features/admin-telemetry`:

- `PhilLlmHealthWidget` — the 15-minute rollup card. Polls `get_phil_llm_health(nonprofit_id_in)` every 30 seconds. Renders three sections: success rate (color-coded against 95%), bucket breakdown, estimated cost per hour.
- `PhilLlmHealthRoute` — the auth-gated route component. Resolves the active nonprofit via `useOrganization`, calls `philLlmHealthApi.isViewer(...)` to confirm the user has `owner | admin | executive_director` on `nonprofit_team`, then renders the widget.

Both are exported by `index.ts` and imported by the app router config at `src/app/routes/protectedProductRoutes.tsx`.

## Route

`/admin/phil-llm-health` — mounted under `withProtectedRoute` (any signed-in user reaches the page). The per-nonprofit role gate happens inside `PhilLlmHealthRoute` and is enforced again at the RPC layer for defense in depth.

## Data path

The widget never touches Supabase directly. All reads go through `@api`:

- `philLlmHealthApi.fetch(nonprofitId)` wraps `supabase.rpc('get_phil_llm_health', ...)`.
- `philLlmHealthApi.isViewer(nonprofitId)` wraps `supabase.rpc('is_phil_llm_health_viewer', ...)`.

Both RPCs are `SECURITY DEFINER`, defined in `supabase/migrations/20260601070000_phil_llm_calls.sql`, and enforce the same `nonprofit_team` role gate that the table's RLS enforces.

## What it does not do

- No deep imports. Always import from `@/features/admin-telemetry`; do not reach into `components/*` from outside the feature folder.
- No raw `supabase.from(...)` calls in components. Everything goes through `philLlmHealthApi`.
- No mutations. The widget is read-only.
- No platform-admin gating. The page is for nonprofit admins on `nonprofit_team`, not for Mind Light staff admins.

## References

- Spec: `.claude/plans/2026-05-27-llm-observability-and-smoke-tests/spec.md`
- Migration: `supabase/migrations/20260601070000_phil_llm_calls.sql`
- Domain API: `src/api/domains/philLlmHealth.ts`
- Runbook section: `docs/engineering/PHIL_RUNBOOK.md` (LLM observability + alerts)
