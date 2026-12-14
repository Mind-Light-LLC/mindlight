# Donors (`src/features/donors/`)

The nonprofit-side donor workspace: a Today stewardship worklist with three
question cards and the week strip, the donor directory with saved segments and
the person sheet (holding what Phil knows, pre-meeting donor briefs, notes, and
tasks), governed outreach (single notes and audience mailers, both
approval-gated), the truthful Sent & Pending log, and the derived Reports
(retention, lapsed, year-end statements).

## Surfaces (tab nav in `DonorsView.tsx`)

Every surface here works end to end against real tables or pure derivations
from `donations`.

- **Today** - `DonorsTabPhilRead` (`tab-phil-read/`), `AttentionView` +
  `donor-attention/` (three stewardship question cards with live-streamed Phil
  notes, rising-donor pre-call briefs, Side Workspace live-draft handoffs, and
  the week strip), and `TodayFollowUps` from `donor-activity/`.
- **People > Directory** - `DonorCRMTable` + `donor-crm/` + `donor-table/` +
  `donor-profile/` (the person sheet holding What Phil knows, pre-meeting
  `DonorBriefGenerator` + `donor-brief-generator/` briefs with `SuggestedAsk`,
  logged notes in `ActivityTimeline`, and tasks in `FollowUpList`), with
  `donor-segment-chips/` applying saved segments as filters.
- **People > Segments** - `DonorSegmentBuilder` + `donor-segment-builder/`
  (saved to the `donor_segments` table via `@api`).
- **People > Commitments** - `donor-pledges/`: pledges with installment
  schedules and recurring giving derived from gift history.
- **Outreach > Outreach** - `donor-outreach-log/` + `donor-mailers/`: Mailers
  and Sent & Pending unified into one surface with three states (`Drafts`,
  `Waiting on approval`, `Sent`). Retired `mailers` and `activity` addresses
  alias to `outreach`.
- **Outreach > Automations** - `donor-automations/`: stored "when X, do Y"
  stewardship rules in `donor_automation_rules`. Checked in the browser when
  the tab opens on the workspace mount; rules post a task or queue a draft for
  approval and never send directly.
- **Reports** - `donor-reports/`: year-over-year retention, lapsed
  (LYBUNT / SYBUNT) and year-end giving statements, as three views behind one
  segmented control. Derived entirely from the donation rows this view already
  holds: no API module, no migration, no fetch.

## Data

Reads and writes go through `@api` (`donationsApi`, `donorSegmentsApi`,
`donorPledgesApi`, `donorOutreachApi`, `donorAutomationsApi`,
`intelligenceApi`, `orgActivityApi`). Single-donor notes and mailer sends both
stage `communications.send` work items so nothing leaves the workspace without
an approver's click.
