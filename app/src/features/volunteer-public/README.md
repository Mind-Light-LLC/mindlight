# Volunteer public page

The no-login page a nonprofit hands to a would-be volunteer:
`/volunteer/:orgRef`, registered in `src/app/routes/homeMapWorkRoutes.tsx` next
to the other public per-org surfaces. `orgRef` is a nonprofit id or a name slug;
`resolveNonprofitRouteId` (in `@features/discovery-public`) resolves either, so
the address is the same shape as `/nonprofit/:id`.

## Why it exists

The workspace's Promote subtab printed `mindlight.studio/volunteer/<slug>`,
offered "Generate QR Code", "Embed Widget" and "Preview Page", and reported
sign-up and conversion stats. None of it was connected: there was no
`/volunteer/` route, the three buttons had no handlers, and the conversion rate
divided roster additions by an unrelated count of `page_view` events. T082 was
opened against that surface with the instruction to build it or delete it.

## What is real, and what is deliberately not

- **Reads.** `useDiscoveryProfile`, the same anon-safe fetch that serves
  `/nonprofit/:id`. No new query, no new column exposed to `anon`. That fetch
  already returned `volunteer_opportunities` filtered to `status = 'active'` and
  nothing rendered them; this page is the consumer.
- **Publishing is enforced in the database**, not here:
  `volunteer_opportunities_select_norm` grants `anon` SELECT only where
  `status = 'active'` (narrowed by `20260812002236`). The client filter is a
  second belt.
- **Capture is a proposal through the `volunteer-enquiry` Edge door**
  (step 3 of the coordination loop, `docs/product/COORDINATION_LOOP.md`).
  `VolunteerEnquiryForm` posts name, a reply address and a note with no
  session; the door refuses bots (a honeypot), rate-limits by address
  (durable, fails closed), checks the posting is open, and writes
  `public.volunteer_enquiries`, a row the browser can never write itself. The
  visitor is told in the door's own words that the organization decides and
  will reply by email. The published contact address is offered only when the
  door cannot be reached, and only if one exists.
- **Every posting says who published it and when it last changed**
  (`postedAt`, `updatedAt` on the public row): the freshness a published
  subset owes the person reading it.
- **The organization decides in the workspace** (Team, Approvals, Volunteer
  enquiries): confirm stages a confirmation note into the outbound queue for a
  named approver to send, decline records a refusal. Both are stamped
  server-side. This replaced the mail draft on 2026-09-14; `volunteer_signups`
  still requires a `profile_id` and is untouched.
- **Measurement.** The page emits `volunteer_page_view`; opening the form emits
  `volunteer_enquiry_started`; the door accepting the row emits
  `volunteer_enquiry_submitted`. All fire-and-forget through `track()` in the
  same way the hosted giving page does. The Promote subtab counts the first
  two, so both numbers it shows are of this funnel and no other.

## Embedding

`?embed=1` drops the header and purpose paragraph so the page sits inside an
iframe on the organization's own site. That works rather than looking like it
does: CloudFront response headers sets `frame-ancestors https: ...` in the CSP and sends no
`X-Frame-Options`, so any https origin may frame it.
`buildVolunteerEmbedSnippet` produces the snippet the Promote subtab hands out.

## Structure

- `VolunteerSignupPage.tsx` — the route element. Loading, not-found, empty and
  listing states.
- `VolunteerOpportunityCard.tsx` — one posting, public voice, the freshness
  line, and the button that opens the form.
- `VolunteerEnquiryForm.tsx` — the proposal form and its three outcomes: sent
  (the door's sentence), refused (the door's reason, plus the fallback address
  when one exists), sending.
- `volunteerSignupLinks.ts` — PURE. Paths, absolute URLs, the embed snippet and
  the mailto (kept for the workspace's copy of the address). Imported by the
  workspace side too, which is what keeps the printed address and the served
  route from drifting apart again.
- `volunteerPublicModel.ts` — PURE. Normalizes raw rows into what a stranger
  reads. A missing field renders nothing; it never fills in a placeholder.

## Imports

Use the barrel: `import { VolunteerSignupPage } from '@features/volunteer-public'`.
This feature is deliberately NOT part of `@features/volunteers`: that barrel
pulls the whole volunteer workspace, and a stranger's first page should not
download it.
