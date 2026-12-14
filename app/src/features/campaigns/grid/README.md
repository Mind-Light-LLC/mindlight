---
surface: campaigns-card-page
purpose: See how far the campaign is toward its goal, and open the one piece of campaign work that needs you.
audience: staff
status: built_dark
# Declared by migrations, not introspected by this cell. Reads run under the caller's session.
authority: RLS membership in public.nonprofit_team for the row's nonprofit_id, on every read below
reads:
  - 'src/features/campaigns/hooks/useCampaigns (campaignsApi.listOrdered, fetchDonations, fetchGrantApplications)'
  - 'src/hooks/usePledges (listDonorPledges)'
  - '@api campaignsApi.derivedTotals (public.campaign_totals)'
  - 'public.campaigns, public.donations, public.nonprofit_grant_applications'
  - 'public.pledges, public.pledge_installments'
writes: [] # Pop-ups and the blueprint sheet reuse today's tab bodies and save handlers unchanged.
upstream: [feature-flags, phil, widgets]
proven_by:
  - 'src/features/campaigns/grid/data/campaignsPageData.test.ts'
  - 'src/features/campaigns/grid/data/CampaignsPageDataProvider.test.tsx'
  - 'src/features/campaigns/grid/cards/faceModel.test.ts'
  - 'src/features/campaigns/grid/cards/raisedFace.test.ts'
  - 'src/features/campaigns/grid/cards/giftRangeFace.test.ts'
  - 'src/features/campaigns/grid/cards/caseFace.test.ts'
  - 'src/features/campaigns/grid/cards/quietPhaseFace.test.ts'
  - 'src/features/campaigns/grid/cards/timelineFace.test.ts'
  - 'src/features/campaigns/grid/cards/campaignsCards.test.tsx'
  - 'src/features/campaigns/grid/deepLinks.test.ts'
  - 'src/features/campaigns/grid/CampaignsCardPage.test.tsx'
  - 'src/features/campaigns/CampaignsView.routing.test.tsx'
---

# Campaigns card page

The Campaigns working page as one grid of cards, mounted dark behind the `campaigns.card_grid`
per-organization flag (`.claude/plans/workspace-card-grid/`; mockups approved 2026-11-16). When
`campaigns.card_grid` is off, or when `CampaignsView` is mounted embedded inside Programs
(`embeddedSubsection` in `src/features/programs/programs-view/ProgramsTabContent.tsx`), the view
renders today's subsection tabs unchanged.

- `data/` is the one read. `CampaignsPageDataProvider` fills `CampaignsPageData` once from
  today's hooks, cards read it through `useCampaignsPageData()` and never the hooks, and
  `campaignsPageFixture` fakes a whole page for tests and previews.
- `cards/` holds the pure faces (`raisedFace`, `giftRangeFace`, `caseFace`, `quietPhaseFace`,
  `timelineFace`) and their five resizable `CardModule` definitions (`RAISED_CARD`,
  `GIFT_RANGE_CARD`, `CASE_CARD`, `QUIET_PHASE_CARD`, `TIMELINE_CARD`) registered on
  `page: 'campaigns'` and exported as `CAMPAIGNS_CARD_MODULES`.
- `CampaignsCardPage.tsx` mounts `WorkspaceCardPage` over `CampaignsPageDataProvider` on
  `page: 'campaigns'` with Campaigns blue accent variables, saved card layouts
  (`createSavedCardLayoutStore`), live `Arrange` mode and bottom card tray, the `Campaigns synced`
  freshness pill, the `CampaignBlueprintSheet` create/edit drawer, and `CampaignDocumentEditor`.
- `deepLinks.ts` maps today's tab ids (`campaigns:overview`, `campaigns:case-builder`,
  `campaigns:quiet-phase`, `campaigns:timeline`) onto the `card` query parameter so existing
  addresses open the corresponding card pop-up.

## The reads

Each read has its own state (`reads.campaigns`, `reads.pledges`, `reads.giftTotals`). A
failed read and an empty result are different faces, and a figure that could not be read is
"not available", never $0.

- Campaigns come from `useCampaigns`. That hook invents a campaign for each gift label when
  an organization has none, with a goal of 1.5 times its gifts. `cardCampaigns` drops those.
- Pledges come from `usePledges`. A pledge counts for a campaign only when it names it
  (`leadGift.ts`'s rule). `retry` cannot read them again: the hook exposes no retry yet.
- Received money comes from `campaignsApi.derivedTotals`, which the Campaigns tab does not
  read today. The `campaigns.raised` the tab shows is a stored column nothing recomputes
  (see `src/api/domains/campaigns.ts`), so Raised does not use it. Until the Overview body
  reads the view too, the card and its pop-up can show different totals.

## What the record does not hold

- **A gift table.** Nothing records how many gifts of each size a goal needs. The one target
  the app holds is the quiet phase's lead gift: one gift of at least 20 percent of the goal.
  `gift-range` shows that level with its target and the rest as "no target set".
- **The current phase.** The seven-phase plan (`timeline/phaseData.ts`) is a template whose
  ticks and dates are never saved. `phaseId` stays null until the record holds it.
- **Prospects.** No surface records one, so `prospects` is null and Quiet phase says so.
- **Sign-off on the case.** `campaigns.document_content` keeps one draft: no number, no approver.
