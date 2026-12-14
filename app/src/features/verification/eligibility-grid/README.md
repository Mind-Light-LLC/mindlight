---
surface: verification-eligibility-grid
purpose: Prove income and household size from the source and have a named person approve each result before it counts, while issuing, renewing, and expiring eligibility passes.
audience: staff
status: partial
authority: Active nonprofit_team membership under RLS; receipt approval requires a second named approver; confidential cases stay hidden from non-assigned staff and never get a Wallet pass.
reads:
  - '@api/domains/eligibilityVerification (getVerificationOverview, VERIFICATION_PRIVACY_CONTRACT, VERIFICATION_SOURCE_CONNECTORS)'
  - 'WorkspaceDataContext, WorkspaceContext, AuthContext'
writes:
  - '@api/domains/eligibilityVerification (stageVerificationLinkRequest, approveEligibilityReceipt)'
upstream: [feature-flags, phil, widgets]
downstream: []
information_budget:
  primary: Verification queue of in-progress links and pending income-band receipts awaiting a named approver.
  secondary:
    - Waiting for approval count, assurance tier shares, and active eligibility passes
    - Program rule packs, expiring proofs, and 14-day emergency exceptions
  deferred:
    - Send verification link modal, card pop-up workbenches, source posture, and kept-vs-never-kept privacy contract
---

# Verification Eligibility Grid

Implements `planned_surfaces.verification` (`D-2026-11-17b`, Wave 3) behind the dark per-organization
flag `verification.eligibility_grid` (default off) on teal accent `#0f766e`. When the flag is off,
`VerificationView` preserves 100 percent of existing Compliance view behavior.

## Hard invariants

- Never displays dollar income amounts, bank logins, account numbers, bank statements, transactions,
  or employer details. Income is formatted exclusively as band and percent of AMI or FPL.
- Never displays `IRS transcript with Form 8821 consent` or `Utility account` as anything other than
  `Not connected`.
- Confidential (`restricted`) households are hidden from non-assigned staff across every card count,
  queue row, exception list, and modal selector, and never receive an Apple or Google Wallet pass.
- Self-approval is forbidden: `checkReceiptApprovalEligibility` and `approveEligibilityReceipt`
  require a second named approver distinct from `createdBy`.
