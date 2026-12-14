# Donor workspace (/giving)

The first-class donor surface: a guarded workspace at `/giving` with sidebar tabs Home, Donations, Impact, Saved, Volunteering, and Payment methods. The fixed-left "My giving" drawer this feature used to ship is retired (founder-approved persona-workspace design, 2026-06-12): the active context owns the sidebar and its tabs, and no persona UI overlays another context's workspace.

## Route map

Single route table entry `/giving/*` (lazy via the barrel), internal routes in `GivingWorkspacePage.tsx`:

- `/giving` Home (metric cards from real donations data)
- `/giving/donations` existing `GivingTab` (history + receipt downloads)
- `/giving/impact` honest v1 empty state (stories arrive after a first completed gift)
- `/giving/saved` existing `SavedOrgsTab`
- `/giving/volunteering` existing `VolunteeringTab`
- `/giving/payment-methods` links to the existing `/billing` page (which owns Stripe sessions)
- unknown sub-paths redirect to `/giving`

## Donor context rule (explicit, never implicit)

`RequireDonorContext` + `hooks/useDonorContext.ts` + `src/lib/auth/donorContext.ts`:
a donor context exists iff `profiles.user_type === 'donor'` OR `profiles.account_intent === 'donor'` OR the user has at least one completed donation (one-row probe through `financialsApi.queryDonations`, fail closed on error). Signed-out visitors go to `/login` with `state.from`; signed-in users without donor context go to their dashboard when they have one, else `/map`. Nonprofit admins and volunteers without donor signals see no giving UI anywhere.

## What it owns

- `GivingWorkspacePage.tsx` (route element: guard + internal routes + shared model)
- `RequireDonorContext.tsx` (guard) and `hooks/useDonorContext.ts` (context resolution)
- `components/` (workspace layout + Giving / Saved / Volunteering tab content)
- `pages/` (thin pages wrapping the tab content, plus Home / Impact / Payment methods)
- `hooks/useDonorHubModel.ts` (all reads; no component fetches on its own)
- `lib/giving.ts` (status labels, completed-only totals, USD formatting), `lib/donorHomeMetrics.ts` (Home metrics), `lib/toDonorReceipt.ts` (receipt mapping)

The context switcher at the top of the sidebar is the shared `src/components/ui/WorkspaceContextSwitcher.tsx` (persona-neutral, reused by later funder and dashboard slices).

## Data flow (reads only, via @api barrels)

- Donations: `financialsApi.listDonorDonations(user.id)` (join carries `name, logo_url, ein, mailing_address` for receipts)
- Donor-context probe: `financialsApi.queryDonations` one-row existence read (completed only)
- Saved orgs: `useSavedNonprofits(user.id)` over `saved_nonprofits` (profile store, cross-device); `mergeLocalFavoritesToProfile(user.id)` runs once per workspace entry (ref-guarded) and stays in the map auth button effect
- Volunteering: `financialsApi.queryVolunteerLogs` + `eventsApi.queryRsvps`
- Workspace org name (context switcher): `getNonprofit(id)`, label falls back to "Your organization"
- RLS: donors read their own `donations` rows and own `saved_nonprofits` rows; this feature changes no policies

## Event contracts

- `toggle-personal-hub`: RETIRED with the drawer (2026-06-12). All former dispatch sites (navbar account item, mobile menu, `DiscoveryMapAuthButton`, Homepage hero, `ImpactPortfolioView`) now navigate to `/giving`. The `useGlobalAppEvents` listener is gone; any stale dispatcher is a no-op.
- `favoritesUpdated`: dispatched by the favorites merge and map toggles; the model listens and refetches the saved query

## Founder decisions

- Identity vs context: one signed-in identity can hold several contexts (personal giving, nonprofit workspaces, funder org later); the active context owns the tabs
- Contexts are explicit: no donor surface for identities without donor signals
- Receipts are download-only (emailed receipts are donations v1)
- No wealth or capacity signals anywhere; nothing here is tier-gated or tier-ordered
- Honest copy only: real status labels, completed-only totals, no fabricated chrome
- Impact-updates feed deferred until after the outbox event spine

## Imports

Use the barrel: `import { GivingWorkspacePage } from '@features/donor-hub'`. No deep imports in or out.
