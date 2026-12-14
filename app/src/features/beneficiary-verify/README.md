---
surface: beneficiary-verify
purpose: Let a resident verify household income, residency, and household size once and share zero-PII signed eligibility bands across nonprofit programs.
audience: public
status: partial
authority: Beneficiary consent grants and caller-scoped RLS on eligibility_verification_sessions, verified_eligibility_claims, and beneficiary_consent_grants gate every read, share, and instant revocation.
reads:
  - '@api/domains/clearinghouse/eligibilityVerifyApi'
  - 'public.eligibility_verification_sessions'
  - 'public.verified_eligibility_claims'
  - 'public.beneficiary_consent_grants'
writes:
  - 'eligibility-verify Edge function (session creation, zero-PII claim minting, consent share, instant grant revocation)'
upstream: []
downstream: [widgets]
information_budget:
  primary: One clear consent and source-connect step that mints a reusable 180-day zero-PII eligibility proof.
  secondary:
    - Privacy guarantee confirming raw pay stubs, bank files, and SSNs are discarded in memory
    - Signed income FPL band and state/ZIP residency summary with receipt hash
    - Active nonprofit consent shares with one-tap revocation
  deferred:
    - Raw upstream Plaid or payroll payloads (never stored or displayed)
    - Funder, board, or donor views (never granted access to beneficiary claims)
proven_by:
  - 'src/features/beneficiary-verify/BeneficiaryPhoneApprovalPage.test.tsx'
  - 'src/features/beneficiary-verify/PhilVerifyOnceCard.test.tsx'
  - 'npm run surfaces:gate'
---

# Beneficiary Verify

Zero-PII household benefits verification surfaces for Mind Light's "Verify Once, Apply Everywhere" workflow: the mobile phone approval link flow (`/verify/eligibility/:token`) and the workspace `PhilVerifyOnceCard` wallet card.

## Entry points

- `BeneficiaryPhoneApprovalPage.tsx` (route: `/verify/eligibility/:token`)
- `PhilVerifyOnceCard.tsx` (embedded in the beneficiary portal grid)

## Internal structure

- `BeneficiaryPhoneConnectStep.tsx` (step 2 source selection, household size attestation, and immediate consent share toggle)

## Imports

Use the barrel: `import { BeneficiaryPhoneApprovalPage, PhilVerifyOnceCard } from '@features/beneficiary-verify'`. Do not import deeper than the feature root from other features.
