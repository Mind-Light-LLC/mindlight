# Design partner

The public front door for the design partner program (`/design-partner`). Larger organizations that already run a system of record land here, usually from a direct link sent after a conversation rather than from site navigation, so the page carries the whole pitch instead of assuming context.

It is an **application**, not a signup. The extra friction is deliberate: an application you can be turned down for is worth more than a form filled in four seconds, and the free-text answers are what a first conversation actually starts from.

## Entry points

- `DesignPartnerView.tsx` (route: `/design-partner`) composes the pitch, the terms, and the application, and owns the submitted state.
- `DesignPartnerForm.tsx` is the application itself. It records through the `@api` barrel (`applyForDesignPartnership`).
- `DesignPartnerAnnouncementBar.tsx` is the gold strip on the homepage that sends a visitor here in the first place. It is the top of the funnel; the page above is the middle.

## The announcement bar

Rendered by `AppShell`, not by the homepage, because the public nav is `position: fixed` at `top: 0` and would otherwise cover a bar in normal flow. The two stack instead: the bar is fixed above the nav's z-index, and the shell passes `topOffset={ANNOUNCEMENT_BAR_HEIGHT}` to `Navbar` while it is visible.

Three things follow from that arrangement and are easy to break:

- **The bar's height is fixed and the headline never wraps** (`white-space: nowrap` plus ellipsis). If the copy is allowed to reflow to two lines, the bar grows, the nav offset no longer matches, and the nav overlaps it. Change `ANNOUNCEMENT_BAR_HEIGHT` and the copy together, or not at all.
- **Which routes show it is decided in `getRouteShellMeta`**, not here. It is homepage-only and gated on `showGlobalNav`, so it can never appear on a page with no nav to sit above. Widen it there.
- **Dismissal is shared state.** `useAnnouncementDismissal` is owned by the shell because both the bar and the nav offset need the same answer. Dismissal persists in `localStorage` and degrades to visible if storage throws (private mode, embedded webviews).

## Internal structure

- `designPartnerContent.ts` holds every string and option list, so the pitch and the price can be edited without touching layout. The headline numbers live in one exported `TERMS` object.
- `DesignPartnerPitch.tsx` is layout only for the four sections above the form: what the partnership is, the two-way trade, the price, and the honest disclosure.
- `DesignPartnerFields.tsx` holds the field primitives (labelled text, textarea, select, chip multi-select) so the form file stays about the application's shape.
- `designPartnerStyles.ts` shares the glass surface with the waitlist page so both public capture surfaces read as one product.

## Positioning rules baked into the copy

- Never offer to replace the system of record. Raiser's Edge or Salesforce stays; we read from it.
- Price is shown in the open. Not publishing a number is the behavior this product is positioned against, and it is the single most common complaint about the incumbents.
- **State the offer, do not deny the alternative.** Card titles say what the partnership is ("It reads from your system of record"), never what it is not. A denial makes the reader hold the wrong idea in their head to understand the right one, and it reads as hedging. There is a test asserting no heading on this page starts with "Not ".
- **No cohort count in the copy.** Five is the real capacity limit and it lives in `docs/product/DESIGN_PARTNER_PROGRAM.md`, but announced scarcity from a company with no references at this scale reads as a technique rather than a constraint.
- The disclosure block ("Before you apply") states the SOC 2 gap and the exit terms up front, because a large organization finds both in diligence anyway and hearing it first is the only version that builds trust.
- House rules apply to every string here: no em dashes, never market "CRM", say "finances" not "money", mindlight.studio only.

## Data

Writes go to `public.design_partner_applications` via the single API write path `applyForDesignPartnership` (`src/api/domains/designPartner.ts`). The table is insert-only from the anon browser client (no anon SELECT policy); reads and triage are admin-only via `public.is_admin()`. Do not chain `.select()` onto the insert.

Until the migration is applied to the linked project and `npm run types:supabase` has run, the table is absent from the generated `Database` type; the API module carries a narrow local insert type for the interim and says so in its header.

## Imports

Use the barrel: `import { DesignPartnerView } from '@features/design-partner'`. Do not import deeper than the feature root from other features.
