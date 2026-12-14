---
surface: programs
purpose: Let a nonprofit operator define the programs it runs, open each one into its own workspace, and see who each program serves against one shared record of the person.
audience: operator
status: partial
# nonprofit_programs SELECT is USING (true) on prod (programs.ts, QH-02 note); writes go
# through nonprofit-api manage-programs, which requires an authenticated org member.
# The case spine (people, program_enrollments, service_events) is read and written
# through the CALLER'S session, so RLS plus public.can_see_person() (the
# confidentiality gate) is the authority. Proven by object in
# .claude/plans/2026-09-05-case-management-spine/security-attestation.md.
authority: authenticated org member (public.nonprofit_team or public.nonprofit_admins) for the row's nonprofit_id; restricted people additionally require leadership or ownership of one of their enrollments
reads:
  - '@api/domains/programs'
  - '@api/domains/campaigns'
  - 'public.nonprofit_programs'
  - 'public.people'
  - 'public.program_enrollments'
  - 'public.service_events (via people_served_count only)'
  - 'supabase/functions/nonprofit-api (manage-programs)'
writes:
  - 'public.nonprofit_programs (via manage-programs)'
  - 'public.people (via manage-programs, caller session)'
  - 'public.program_enrollments (via manage-programs, caller session)'
upstream:
  [
    phil,
    program-surfaces,
    campaigns,
    creation-studio,
    forms,
    field-reports,
    feature-flags,
    widgets,
    financials,
    donors,
    grants,
  ]
downstream: [dashboard, home, grants]
information_budget:
  primary: The programs this organization runs, and inside Beneficiaries, the person and which programs they are enrolled in.
  secondary:
    - How many distinct people the organization served in the last 30 days, across all programs
    - Each enrollment's status and when it began
    - Whether a person is confidential (restricted to leadership and their caseworker)
---

# Programs

Where nonprofit operators define their programs, beneficiaries, outcomes, and budgets, and where each program opens into its own workspace tab.

## Entry points

- `ProgramsView.tsx` (dashboard tab `programs`) with three header-level tab groups: **Programs** (Workspaces directory, Templates), **Campaigns** (the embedded `CampaignsView`: Overview, Case Builder, Quiet Phase, Timeline), and **Beneficiaries** (Enrolled, Import; reuses `useBeneficiaries` + the `Beneficiary*` components). Forms, Outcomes & KPIs, and Budget Allocation moved INTO the per-program workspace on 2026-08-04 (spine editor + Records section); a flag-gated `PORTFOLIO_TAB_GROUPS` alternative sits behind `VITE_PROGRAMS_PORTFOLIO` (default off).
- `ProgramWorkspace/ProgramWorkspaceView.tsx` (per-program workspace opened as a `programs:workspace:<id>` tab): ONE scrolling page whose tab bar scrolls between the Canvas, Records, Campaigns, and Finances sections.
- `blueprint/ProgramBlueprintSheet.tsx` + `blueprint/ProgramComposer.tsx`: program creation and editing. The old multi-step `ProgramWizard` was DELETED (mounted nowhere since the Blueprint sheet shipped); only `ProgramWizard/types/programSpec.ts` and two support files remain because live code still imports the types.
- Phil paths: `program_intake` stages a create card in chat (approval executes the governed `program-create` assistant action and composes the starting `program_surface_v1`), `surface_edit` stages tool additions onto an open program, and templates (`templates/TemplateBankTab.tsx`) seed drafts plus a starting surface.

## Internal structure

- `programs-view/`: the org-level tab bodies (`DirectoryTab`, `BeneficiariesEnrolledTab`, `BeneficiariesImportTab`, `FormsTab`), tab-group constants, and data hooks (`useProgramsData`, `useProgramFinancials`).
- `ProgramsViewComponents/`: the program grid card (`ProgramCard`) and the portfolio financial health stripe.
- `templates/`: the template catalog, `templateToDraft`, and `buildTemplateSeed` (spec + surface seeding).
- `blueprint/`: the creation sheet, composer sections, and `programDraftContract.ts` (mirrored verbatim to Edge for Phil's staged intake; `creation:mirror:check` enforces parity).
- `ProgramWorkspace/`: per-program workspace shell with its own `components/`, `hooks/`, `tabs/`, `pulse/`, `metrics/`, `actions/`, and `constants/`.
- `components/`: beneficiary management (`BeneficiaryAddForm`, `BeneficiaryImportPreview`, `BeneficiaryTable`, `BeneficiaryToolbar`), spine editing banner, and the website-import CTA, plus `spine/` for program-spine UI.
- `hooks/`: `useBeneficiaries`, `useProgramPhilActionHandoff` (Phil LAM action bridge).
- `artifacts/`: program artifact types, seeding from spine, and the `useProgramArtifacts` hook.
- `constants/`: workspace tab id helpers and storage keys.
- `utils/`: pure helpers (campaign linkage, website-import detection).

The generative program home (module registry, surface renderer, proposer UI) lives in the sibling feature `src/features/program-surfaces/`; the grammar is `src/lib/programSurfaceV1.ts` with its Edge mirror.

## Imports

Use the barrel: `import { X } from '@features/programs'`. Do not import deeper than the feature root from other features.

## Related docs

- `docs/engineering/PROGRAM_ARTIFACT_LIBRARY.md`
