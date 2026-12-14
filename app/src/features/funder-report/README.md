---
surface: funder-report
purpose: Let nonprofit staff prepare or resume one editable grant report from an awarded grant and its recorded evidence.
audience: staff
status: partial
authority: 'Grant source preparation rechecks session identity, active membership, and Finance, Grants, and Programs capabilities; report revisions require team-member RLS.'
reads:
  - '@api loadGrantReportSources'
  - '@api orgReportArtifactsApi'
  - '@features/grants useGrants'
  - '@features/artifacts useDocumentTheme'
writes:
  - '@api orgReportArtifactsApi.save'
upstream: [artifacts, grants]
downstream: []
information_budget:
  primary: Create or resume one grant report.
  secondary:
    - Source and review state that changes whether staff can continue
    - A deliberate report brand choice
    - The saved version available for editing and export
  deferred:
    - Recipient-specific form selection and validation
    - Raw source records and citation detail
    - External submission or filing
proven_by:
  - src/features/funder-report/report-workspace/GrantReportWorkspace.test.tsx
  - src/features/financials/tabs/ReportingWorkplace.test.tsx
  - npm run surfaces:gate
  - npm run schema:gate
---

# Funder report

The last leg of the operating loop, and the only artifact in it that leaves the
building.

Everything upstream exists so this document can be true. An allocation ties the
money to a program, a field worker reports what happened, a person accepts that
report as an outcome, and this turns all of it into what a program officer reads.

```
grant ─allocate─▶ program ─field report─▶ proposal ─accept─▶ outcome ─▶ this PDF
```

## Where the pieces live

| Piece                                  | Path                                   |
| -------------------------------------- | -------------------------------------- |
| The report model and its honesty rules | `src/lib/export/funderReport/model.ts` |
| The PDF renderer                       | `src/lib/export/funderReportPDF.ts`    |
| Workspace inputs, assembled            | `assembleFunderReportInput.ts`         |
| The export button                      | `GrantReportExportButton.tsx`          |

The model and the PDF sit with the other exporters in `src/lib/export/` because
they are the same kind of thing as the financial report and the grant application
package, and they follow the same `generate*` / `download*` pattern.

## The two rules that shape it

**A figure nobody can support is not rendered as a number.** `null` means not
recorded and prints "Not recorded". It never prints as zero. Zero and unknown are
different claims, and a funder report is exactly where confusing them is a lie
rather than a rounding error. An org with no expenses coded to a program has not
spent nothing; nobody has told us what it spent.

**Unsupported figures are named before the numbers, not after.** The PDF leads
with a notice listing every figure carrying a blocking gap, so the person sending
it cannot miss what the document could not see. A report that quietly omits its
holes is worse than one that admits them.

Those two come from `src/lib/provenance/types.ts`, whose own header says these
figures go into "a board packet or a funder report" and that a number whose origin
cannot be inspected is a liability. Each figure carries its formula, its sources
with row counts, and its gaps, and the PDF prints all of it in an appendix so
"where did this come from" is answered in the document rather than in a follow-up.

## What it will not do

**It does not write narrative.** Activities and challenges are written by a
person. When they are empty the PDF says they are not yet written and who writes
them, rather than generating something plausible.

**It does not report on programs this grant has not committed to fund.** Only
programs an APPROVED allocation points at are in scope. A proposed allocation is
intent, so pulling its outcomes and spending in would credit this grant with work
it has not funded.

**It does not count unattributed expenses.** An expense with no `program_id` is
not attributed to this grant, which is the whole reason allocations exist.

## Reads

All under the caller's session and RLS: `grantAllocationsApi.listForGrant`,
`programsApi.list`, `programOutcomesApi.listForPrograms`,
`financialsApi.listTransactions`. Nothing here writes.

`nonprofit_program_outcomes` carries a deliberate public read branch for ATTESTED
rows (`attestation_id IS NOT NULL`), which the verified-donor surface uses. These
reads are org-scoped and land in the membership branch, so an unattested outcome
stays inside the org.
