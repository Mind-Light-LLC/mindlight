---
surface: compliance-card-page
purpose: See whether the organization is meeting its obligations, with the record behind each answer, and open the one that needs you.
audience: staff
status: built_dark
# Declared by migrations, not introspected by this cell. The folder adds no read path of its
# own: every read is one the Compliance tabs or Settings already make, under the caller's
# session and the same row-level security. The page stays admin only (`orgAdminOnly`).
authority: Organization admins only, as the Compliance workspace is today; RLS membership in public.nonprofit_team for the row's nonprofit_id on every read below
reads:
  - 'WorkspaceDataContext (the organization row), AuthContext and UserProfileContext (who is acting)'
  - 'useVerificationSurfaceData (@features/trust attestations and signing key, publicMapApi listing)'
  - 'useCompliancePosture (@api toolkitApi, teamApi, financialsApi, grantsApi, grantAllocationsApi, complianceAttestationsApi, verificationPublicApi)'
  - 'useAwardReportObligations (@api grantsApi.listApplicationsEnriched, grantsApi.listMilestones, grantsApi.list, grantMilestonesApi.listForNonprofit)'
  - '@api (orgAssertionsApi.listOrgRecordFacts), only while orgRecordModelV2Enabled is on'
  - 'public.org_assertions'
writes:
  - "Pop-ups reuse today's Compliance tab bodies (policy attestations, identity and 501(c)(3) verification, owner door, and go-live gates); card arrangement persists locally on this device."
upstream: [feature-flags, phil, widgets]
downstream: []
information_budget:
  primary: Obligations met, of every obligation that binds the organization.
  secondary:
    - The verification steps and which are done, plus whether go-live gates and jurisdiction rules are active
    - The facts on the organization's record and where each came from (while orgRecordModelV2Enabled is on)
  deferred:
    - Each card's full workbench inside its pop-up (today's Compliance tab bodies and Settings links)
proven_by:
  - 'src/features/verification/VerificationView.test.tsx'
  - 'src/features/verification/grid/ComplianceCardPage.test.tsx'
  - 'src/features/verification/grid/cards/postureCards.test.tsx'
  - 'src/features/verification/grid/cards/trustAndRecordCards.test.tsx'
  - 'src/features/verification/grid/data/compliancePageData.test.ts'
  - 'src/features/verification/grid/data/CompliancePageDataProvider.test.tsx'
  - 'src/features/verification/grid/data/compliancePageContext.test.tsx'
  - 'src/features/verification/grid/data/compliancePageFixture.test.ts'
  - 'src/features/verification/grid/deepLinks.test.ts'
  - 'src/features/verification/grid/cards/faceModel.test.ts'
  - 'src/features/verification/grid/cards/obligationsFace.test.ts'
  - 'src/features/verification/grid/cards/organizationFace.test.ts'
  - 'src/features/verification/grid/cards/verificationFace.test.ts'
  - 'src/features/verification/grid/workbench/complianceSidePortalBridge.test.ts'
  - 'src/features/verification/grid/workbench/ComplianceWorkbenchChrome.test.tsx'
  - 'src/features/verification/compliance/grantReportItems.test.ts'
  - 'src/features/verification/compliance/nextReportOwedModel.test.ts'
  - 'src/features/verification/compliance/statutoryReportItems.test.ts'
  - 'src/features/verification/compliance/useAwardReportObligations.test.ts'
  - 'src/features/verification/grid/workbench/NextReportOwedSection.test.tsx'
  - 'src/features/verification/grid/workbench/ObligationsWorkbench.test.tsx'
  - 'src/features/verification/grid/workbench/WhereYouOperateWorkbench.test.tsx'
  - 'src/features/verification/grid/workbench/VerificationStandingWorkbench.test.tsx'
  - 'src/features/verification/grid/workbench/GoLiveReadinessWorkbench.test.tsx'
  - 'src/features/verification/grid/workbench/OrganizationRecordWorkbench.test.tsx'
---

# Compliance card page

Mounted by `VerificationView` behind the per-organization `verification.card_grid` flag
(default on for resolved organizations, kill-switchable per organization). Renders Compliance
as one V8 page of teal-accented cards (`page: 'verification'`) with live **Arrange** mode and
deep-link compatibility (`?tab=verification:<subTab>`, `?card=`). The page stays admin only.

- `ComplianceCardPage.tsx` mounts `WorkspaceCardPage` over `CompliancePageDataProvider` with
  the Compliance header, 3D teal orb Phil brief, Audit trail action, URL deep-link sync, and
  device-local saved layout fallback via `createSavedCardLayoutStore()`.
- `cards/postureCards.tsx` defines `obligations` (default `2x2`, with a DR-010 `tablist`
  pop-up across Federal filing, Restricted funds, Governance, and Reports) and
  `where-you-operate` (default `2x1`, showing federal and state rule packs).
- `cards/trustAndRecordCards.tsx` defines `verification` (default `2x2`, opening Owner door
  when eligible plus Identity and 501(c)(3) cards), `go-live` (default `2x1`, showing gate
  status without faking zeros on failed or loading listing checks), and `organization`
  (default `2x1`, shown when `orgRecordModelV2Enabled` is true, with provenance and Settings
  navigation).
- `data/` reads once for every card through `CompliancePageDataProvider`; `compliancePageFixture()`
  supplies deterministic page state for tests.
- `deepLinks.ts` maps `verification:<subTab>` addresses to their card and initial sub-tab.

## Rules the faces keep

- Not checked is its own state. An obligation the engine could not judge is never counted as
  met or as not met, and coming due is counted apart from met.
- A failed read and an empty result are different: a failed record or listing read reports
  failure instead of zero, and an empty record lists five facts as "Not recorded".
- An inferred fact (`provided_or_inferred` other than `provided`) is marked as needing
  confirmation. A sector suggested from the NTEE code is a suggestion, not a recorded fact.
- The record model is dark (`orgRecordModelV2Enabled`, capability `org.record_model_v2`).
  When off, the provider never reads `org_assertions` and the `organization` card is omitted.
