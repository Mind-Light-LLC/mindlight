---
surface: billing
purpose: Let any signed-in person review her account identity, organization subscription, Phil capacity, payment methods, and invoices in one standalone billing record.
audience: operator
status: shipped
authority: ProtectedRoute requires an authenticated Supabase session; organization billing summaries, Stripe portal sessions, and invoice or payment reads enforce active nonprofit_team membership or personal Stripe customer ownership in dashboard-api and stripe-api.
upstream:
  - marketing
information_budget:
  primary: Account identity and organization subscription summary with current plan, role, and workspace status.
  secondary:
    - Monthly Phil usage capacity and workspace entitlements
    - Saved payment methods and Stripe billing portal controls
    - Invoice, receipt, and giving history
  deferred:
    - Full Stripe customer portal management flow
    - Detailed per-turn Phil usage breakdown modal
    - Full workspace settings inside the dashboard
---

# Billing

Standalone `My Billing` surface at `/billing`: any signed-in user sees account identity, organization workspace status, plan tier, Phil usage capacity, payment methods, and invoice or giving history.

## Entry points

- `BillingPage.tsx` (standalone route: `/billing`)
- `billing-page/AccountOverviewCard.tsx` (account identity, role status pill, organization plan summary, and quick actions)
- `billing-page/NoWorkspaceBillingCard.tsx` (honest empty state and personal invoice table when no organization workspace is linked)
- `views/DonorBillingView.tsx`, `views/AdminBillingView.tsx`, `views/StaffBillingView.tsx` (role-specific surfaces rendered by `BillingContent`)
- `PendingMemberWorkspaceBilling.tsx` (claim-in-progress billing landing, wraps `pendingMemberWorkspaceBilling/PendingMemberWorkspaceBillingView`)

## Internal structure

- `billing-page/` (shell layout, top bar styles, `BillingContent`, `AccountOverviewCard`, `NoWorkspaceBillingCard`, `BillingInvoicesTable`, and shared types)
- `views/` (role-specific billing views composed by `BillingContent`)
- `pendingMemberWorkspaceBilling/` (hero, usage columns, entitlements, meter bars, formatters, and types for the pending-member billing screen)
- `components/` (shared billing pieces: `OrgCardSetupForm`, `WorkspaceBillingMetricsCards`, `PhilUsageMeter`)
- `billingUsageTypes.ts` (shared `WorkspaceBillingSummary` types)

## Imports

Use the barrel: `import BillingPage from '@features/billing'`. Do not import deeper than the feature root from other features.
