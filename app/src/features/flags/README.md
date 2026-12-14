---
surface: flags
purpose: Let a person on a nonprofit team flag what broke from the page where it broke, with the evidence attached for them.
audience: staff
status: partial
authority: Authenticated INSERT on public.bug_reports as the reporter, into their own organization, on the reporter's columns only, declared by supabase/migrations/20260917095739_flag_it_tables.sql; applied on production, verified by object 2026-09-18.
reads: [public.bug_reports, public.bug_report_trail]
writes: [public.bug_reports]
upstream: []
downstream: []
information_budget:
  primary: Send one line about what happened, with the evidence attached and shown first.
  secondary: [Pick how bad it is in your own words, Ask for credit on the changelog]
proven_by:
  - src/features/flags/FlagItHost.test.tsx
  - src/features/flags/flagIt.model.test.ts
  - src/features/flags/FlagTrailList.test.tsx
  - src/features/flags/flagTrailQuery.test.ts
---

# flags

Flag it (docs/engineering/FLAG_IT_PROGRAM.md, T422, frames A to C). One sheet on the shared GlassSheet: a line, the severity in the reporter's four words, the evidence shown before send, the changelog credit box, and the receipt with the flag's short id.

- `openFlagIt(detail)` is the one door. The error card calls it today, and only where a host is mounted (`hasFlagItHost`); the rail item and Phil's dock are a later cell (section 8, call 1).
- `FlagItHost` is mounted once in `SceneChrome` beside the Phil dock, takes the organization from the frame, and renders `FlagTrailPane` (Your flags: the trail in the reporter's labels, That fixed it and Still happening) beside its own sheet.
- Evidence is collected in `evidence.ts` from what the client already holds and scrubbed with the Sentry scrubber. Nothing the person did not type.
- Data goes through `flagsApi` on the `@api` barrel; the table is applied on production and `npm run types:supabase` is owed after the land.
- Your flags has two doors: the receipt's Your flags link, and the reporter email's link `/dashboard?flags=<uuid>&answer=fixed|still`, read once by `flagTrailQuery.ts` (a strict UUID and one of the two exact words, anything else null) and then stripped from the URL so a refresh opens nothing; the answer only pre-selects a word, and the click on That fixed it or Still happening stays the only write.
