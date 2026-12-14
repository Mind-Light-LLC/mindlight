---
name: transaction_match
label: 'Match transactions'
goal: 'Match a transaction to an invoice, overhead, or payroll period'
version: 1.0.0
tier: light
workspace: financials
slash: match-transactions
approvalClass: commits_on_approve
inputs: '{ nonprofitId, transactionId, matchKind, vendorInvoiceId? | recurringExpenseId? | periodStart+periodEnd? }'
outputs: 'staged match of a financial_transactions row to invoice / overhead / payroll period'
sources:
  - table: financial_transactions
    access: write
  - table: vendor_invoices
    access: write
factualClaims: []
allowedCitationKinds: []
sideEffects:
  - stage match columns on financial_transactions (commit after approve)
  - optionally mark vendor_invoice paid on invoice match
abstainWhen:
  - the transaction is missing or already matched
  - the human has not confirmed a match target yet
---

Phil transaction_match skill (Edge / Deno runtime).

A `commits_on_approve` WRITE skill that links a bank/books expense to a vendor
invoice, recurring overhead line, or payroll period using Wave B match columns.
The chat loop STAGES the payload; `commit()` runs only from the governed
`transaction_match` action after human approve. Phil never moves cash.
