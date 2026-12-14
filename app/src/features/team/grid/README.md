---
surface: team-card-page
purpose: See who is on the team, who approves each kind of work, and what waits on you.
audience: staff
status: stub
# Declared, not introspected. Every read is one the Team tabs already make through @api.
authority: RLS membership in public.nonprofit_team for the row's nonprofit_id, on every read below
reads:
  - '@api boardItemsApi.list (public.nonprofit_member_tasks, public.phil_work_items)'
  - '@api outboundMessagesApi.listForNonprofit, only when outbound approval is on'
  - '@api capabilityRoutesApi.load (org_positions, org_position_assignments, org_capability_routes)'
  - '@api orgAssertionsApi.listOrgRecordFacts (public.org_assertions), only behind orgRecordModelV2Enabled'
  - 'The workspace roster and staff invitations, handed in by the page (no new read)'
writes: [] # Pop-ups reuse today's Team tab bodies and their existing writes unchanged.
upstream: [feature-flags, field-reports, outbound, phil, volunteers, widgets]
downstream: []
information_budget:
  primary: What waits on you, and who approves each kind of work.
  secondary:
    - The people on the team and who among them can approve
    - The chief executive and board chair on the organization's record
  deferred:
    - Each card's full work, in its pop-up (today's tab bodies, unchanged)
proven_by:
  - 'src/features/team/grid/data/teamPageData.test.ts'
  - 'src/features/team/grid/data/TeamPageDataProvider.test.tsx'
  - 'src/features/team/grid/data/teamPageFixture.test.ts'
  - 'src/features/team/grid/cards/faceModel.test.ts'
  - 'src/features/team/grid/cards/boardFace.test.ts'
  - 'src/features/team/grid/cards/routingFace.test.ts'
  - 'src/features/team/grid/cards/staffFace.test.ts'
  - 'src/features/team/grid/cards/leadershipFace.test.ts'
  - 'src/features/team/grid/cards/coreCards.test.tsx'
  - 'src/features/team/grid/cards/volunteerAndFieldCards.test.tsx'
  - 'src/features/team/grid/deepLinks.test.ts'
  - 'src/features/team/grid/TeamCardPage.test.tsx'
---

# Team card page

`TeamCardPage` renders the Team workspace as one fixed grid of V8 cards behind the
per-organization `team.card_grid` flag (`useTeamCardGrid`), ready for `TeamView.tsx` to
mount once `feat/team-chat-workspace` lands. Nothing outside this folder mounts it yet.

- `data/` reads once for every grounded card, each read with its own state (loading, failed, ready).
- `cards/` holds pure face models and `CardModule` definitions (`coreCards.tsx` for `board`,
  `routing`, `staff`, and `leadership`; `volunteerAndFieldCards.tsx` for `volunteers`,
  `opportunities`, and `field-reports`). Every number carries its denominator and unknown is
  never rendered as zero (DR-006).
- `leadership` is hidden from the grid and registry when `orgRecordModelV2Enabled` is off,
  matching Settings, and `field-reports` follows `isFieldReportReviewEnabled()`.
- `deepLinks.ts` and `TeamCardPage.tsx` map today's active and retired tab ids
  (`team:routing`, `team:outbound`, `team:vol-people`) to the card and pop-up body that hold them.

## Owed

- Mount `<TeamCardPage />` from `TeamView.tsx` behind `useTeamCardGrid(nonprofit?.id)` once
  `feat/team-chat-workspace` lands.
- `@api` page reads and rich faces for `volunteers`, `opportunities`, and `field-reports`, plus
  a saved `team` placement catalog entry when custom arrangement opens on Team.
