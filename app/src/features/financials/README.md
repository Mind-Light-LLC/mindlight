---
surface: financials
purpose: Let an operator trace recorded money through commitments, human decisions and report evidence.
audience: operator
status: partial
authority: 'Invoice RLS requires active nonprofit_admins membership for auth.uid() (live checked 2026-09-10T21:42:34Z); finance decisions additionally require _internal.finance_approval_actor(org, true), UNVERIFIED in production until the staged approval migration is applied.'
reads:
  - '@api/domains/financials'
  - '@api/domains/approvals'
  - '@api/domains/disbursements'
writes:
  - '@api/domains/financials (ordinary invoice and vendor details)'
  - '@api/domains/approvals (version-bound human decisions)'
  - 'supabase/functions/finance-orchestrator'
upstream: [artifacts, donors, feature-flags, funder-report, phil, programs, verification, widgets]
downstream: [settings]
information_budget:
  primary: The organization's recorded money position.
  secondary:
    - Incoming money
    - Commitments needing a decision
    - Report readiness
  deferred:
    - Full invoice and expense review
    - Ledger and source details
    - Report history
proven_by:
  - '.claude/plans/2026-09-10-finance-invoice-review/spec.md'
  - '.claude/plans/2026-09-10-finance-approval-core/schema-attestation.md'
  - 'src/features/financials/approvals/FinanceApprovalReview.test.tsx'
  - 'supabase/tests/financeApprovals.test.sql'
  - 'npm run schema:gate'
---

# Financials

The Finance workspace groups money received, spending, fund balances, and reporting. This is a map of implemented code, not evidence that an organization's books reconcile.

## Entry points and five current pills

[FinancialsView.tsx](./FinancialsView.tsx) renders the `financials` workspace under `/dashboard/:id`. [financialsTabGroups.ts](./utils/financialsTabGroups.ts) defines the navigation; [FinancialsTabContent.tsx](./financials-view/FinancialsTabContent.tsx) selects its bodies. The per-tab required-tier map is empty. Workspace access and the workspace preview prompt remain separate checks.

| Pill      | Route ID   | Implemented body                                                                                                                                                                    |
| --------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview  | `overview` | [OverviewTab.tsx](./tabs/OverviewTab.tsx): cash, runway, and items needing attention.                                                                                               |
| Money In  | `income`   | [MoneyInTab.tsx](./tabs/MoneyInTab.tsx): recorded income, source, status, and program attribution.                                                                                  |
| Spending  | `spending` | [ExpenseTab.tsx](./tabs/ExpenseTab.tsx), with [ProgramBudgetsCard.tsx](./components/ProgramBudgetsCard.tsx): expense attribution, vendors, overhead, requests, and program budgets. |
| Funds     | `funds`    | [FundAccountingTab.tsx](./tabs/FundAccountingTab.tsx), with [CashLiquidityTab.tsx](./tabs/CashLiquidityTab.tsx) as supporting account context.                                      |
| Reporting | `tax`      | [ReportingWorkplace.tsx](./tabs/ReportingWorkplace.tsx): Tax & 990, Board Reports, and a conditional Statements segment.                                                            |

Integrations are opened from Connect Your Tools or Phil Stream & Inline Connect (`Settings > Vault` inspects credentials and what Phil sees). [IntegrationsTab/index.tsx](./tabs/IntegrationsTab/index.tsx) is not a Finance or Settings navigation entry.

## Seven deferred navigation entries

[workspaceDeferredSubTabs.ts](../../config/workspaceDeferredSubTabs.ts) holds the IDs. Retired links resolve through `RETIRED_FINANCE_TAB_HOMES`; the implementations remain in the codebase. Deferral does not mean every former tab has a complete replacement interaction.

| Deferred ID   | Link destination | Current reason and data condition                                                                                                                                                                                                            |
| ------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `payouts`     | Money In         | Settlement/account status belongs with incoming money. Consolidated navigation, not a row-count gate.                                                                                                                                        |
| `receipts`    | Money In         | The old tab embedded Donors. Gift context belongs with the gift; real donor tax receipts remain separate work. No row-count gate.                                                                                                            |
| `mappings`    | Money In         | Classification configuration is not a separate primary finance job. No row-count gate.                                                                                                                                                       |
| `reports`     | Reporting        | Board Reports is already a segment of the Reporting frame. No row-count gate.                                                                                                                                                                |
| `statements`  | Reporting        | The primary entry is consolidated into Reporting. Its segment requires trial-balance data; the dated preflight below found zero trial-balance and account rows.                                                                              |
| `receivables` | Reporting        | The preflight found zero pledges and installments. [ReceivablesTab.tsx](./tabs/ReceivablesTab.tsx) reads them; Finance has no entry point for the existing [Donors pledge form](../donors/donor-pledges/NewPledgeForm.tsx) at this snapshot. |
| `goals`       | Overview         | Zero goal rows in the preflight; the separate [StrategicGoalsTab.tsx](./tabs/StrategicGoalsTab.tsx) remains outside the five primary money/reporting jobs.                                                                                   |

Live aggregate preflight on **2026-09-10 at 19:44:49 UTC** returned zero rows in `trial_balance_lines`, `chart_of_accounts`, `pledges`, `pledge_installments`, and `nonprofit_goals`. These are timestamped counts, not permanent facts or runtime navigation conditions. Recheck them before claiming populated workflows.

[useStatementsAvailable.ts](./tabs/reporting/useStatementsAvailable.ts) checks fiscal periods and their trial-balance lines for the selected organization. It also exposes the Statements segment after a failed read so [StatementsTab.tsx](./tabs/StatementsTab.tsx) can show the failure. A read failure must not be described as zero rows.

## Data and manual entry

All feature consumers import through [index.ts](./index.ts); data access uses the `@api` barrel. [useFinancialData.ts](./hooks/useFinancialData.ts) and [useFinancialsLogic.ts](./hooks/useFinancialsLogic.ts) assemble the source data.

Existing manual surfaces include [RecordIncomeSheet.tsx](./tabs/income/income-channels/RecordIncomeSheet.tsx), the fund register, and program budgets. Income confirmation uses the finance orchestration path. The presence of manual cash or transaction API methods alone does not prove a complete editing UI, safe import matching, or reconciliation with later connector data.

## Figure provenance and output limits

[financeProvenance.ts](./utils/financeProvenance.ts) records formula, sources and row counts, gaps, and as-of context. The finance logic uses unrestricted fund balances for runway when a positive fund ledger backs the split. Otherwise it uses total cash and the bank-account proxy; that estimate is not a verified restricted-fund balance.

[ReportingTab.tsx](./tabs/ReportingTab.tsx) composes report outputs. Each report is prepared from recorded figures into a Studio document with saved versions and review state (the board package under [tabs/reporting/board-package](./tabs/reporting/board-package)); the browser-local board money pack was retired on 2026-09-22 (T401). Neither a rendered report nor a balanced calculation proves source reconciliation or filing authority.

## Related documents

- [Product build map](../../../docs/product/BUILD_MAP.md)
- [Mind Light UI standard](../../../docs/ui-standard.md)
