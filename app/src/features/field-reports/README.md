# Field reports

The human half of the inbound loop: a field worker texts what happened, and a
senior member of the organization decides whether it enters the program record.

This is the inbound mirror of `src/features/outbound/`. Outbound stages what the
organization is about to say and holds it for a named human before it leaves.
Inbound stages what the field reported and holds it for a named human before it
enters the record. Same fabric, opposite direction.

## The chain

```
worker / staff texts or snaps a photo  ->  mms-inventory / phil / stage_photo inserts a PROPOSAL
                                       ->  program_field_proposals (status 'pending')
                                       ->  this surface, decided by a manager or more senior
                                       ->  nonprofit_program_outcomes, program_surface_records,
                                           or service_events + draft case_notes (individual_observation)
```

## What this surface must not do

**It must not guess the metric.** A worker's message carries a number and does not
say what the number counts. `buildOutcomeProposal` in
`supabase/functions/_shared/programFieldProposals.ts` deliberately leaves
`metricName` null, and the review door refuses an accept without one. So the
metric field here starts EMPTY even when a value was suggested, and the copy says
why. Pre-filling a plausible metric would quietly undo the single property that
makes the resulting outcome trustworthy: that a person stated what was measured.

**It must not present a suggestion as a measurement.** Any number read out of the
message is labelled unconfirmed and is editable, because the extraction is a
regex over free text and can be wrong.

**It must not collapse "nobody is enrolled" into "nothing was reported".** Pass
`enrolledWorkerCount` when the caller knows it; zero renders `not-connected`, which
says nothing can arrive rather than claiming the team reported nothing (DR-006).
`useEnrolledFieldWorkerCount` computes it for an org (a walk over its programs,
since enrollments are read per program); Team passes it while the tab is open.

## Authorization

None of it is here. The queue reads through the `field-proposal-review` Edge
function, which re-derives active membership and seniority from the JWT, and the
browser holds SELECT and no write grant on `program_field_proposals`. The flag in
`fieldReportFlags.ts` gates visibility ONLY; flipping it can reveal the surface and
can never grant the right to accept a report. The tab is on by default since
2026-09-24; `VITE_FIELD_REPORT_REVIEW=0` is the off switch.

Accepting requires tier 3 (manager) or better, which is strictly stricter than the
tier 4 floor to be enrolled as a field worker. If the two matched, the review step
would be theatre. Seniority comes from `public.nonprofit_team_role_tier` on the
database, never a role map in TypeScript.

## Where it renders

The Approvals group in Team, beside the outbound queue, because the approvers
already live on that screen and the pending-list read is org-scoped. It is a
defensible placement rather than a settled one: the reports are program evidence,
so the program workspace is the other candidate. Moving it is a props change, not
a rewrite.

## Files

- `FieldReportReviewQueue.tsx` — the queue and its five states
- `FieldReportCard.tsx` — one report, the accept form, the receipts
- `fieldReportFlags.ts` — visibility only
- `useEnrolledFieldWorkerCount.ts`: the enrolled count for the not-connected state
- `index.ts` — the barrel; features import from `@features/field-reports`
