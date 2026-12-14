---
surface: financials
purpose: Let a finance operator inspect and revise the actual approval rule.
audience: operator
status: partial
authority: 'The policy RPCs were absent in production at 2026-09-10T22:57:25Z. Saving requires literal can_manage_policy true from the staged reader and the guarded writer rechecks actual finance authority.'
information_budget:
  primary: The saved approval rule for this record type.
  secondary:
    - Threshold in its recorded currency
    - Required distinct approvers
    - Saved policy revision
  deferred:
    - Approval rules open from one Spending action
---

# Approval rules

This deferred dialog belongs to the financials workspace. The user-approved finance plan and parent approval cover this information budget. It does not add another Spending subtab or duplicate generic workspace access rules.

Thresholds use fixed hundredths and safe-integer storage. The server's revision zero means no custom rule and one required human approval; an absent capability never allows saving. The module uses the existing approvals domain barrel and the shared Modal contract.
