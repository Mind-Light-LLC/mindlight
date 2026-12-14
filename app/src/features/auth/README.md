---
surface: public-login
purpose: Route a person through the sign-in method authorized for their email domain.
audience: public
status: partial
authority: public.sso_domain_lookup resolves verified domains; the auth access-token hook enforces required SSO.
reads:
  - '@api/domains/authSso'
  - 'public.sso_domain_lookup'
writes:
  - 'Supabase Auth session'
upstream: [language-switcher, marketing, simple-landing]
downstream: [dashboard, onboarding-chain]
information_budget:
  primary: Work email and one context-aware continue action.
  secondary:
    - The resolved organization sign-in provider or email-code expectation
    - Account creation for a person without an account
    - Trust and legal context
  deferred:
    - Password recovery and development-only password entry
    - Enterprise identity setup and administrator diagnostics
    - Provider metadata, certificates, and provisioning state
proven_by:
  - 'src/features/auth/login/hooks/useSsoEntry.test.ts'
  - 'npm run surfaces:gate'
---

# Auth

Authentication surfaces for the platform: public login, account creation, password reset, workspace verification, staff sign-in, and the route guards that wrap protected pages.

## Entry points

- `LoginPage.tsx` (route: `/login`), `ResetPassword.tsx` (`/reset-password`), `LogoutScreen.tsx` (`/logged-out`)
- `createAccount/CreateAccountPage.tsx` (route: `/create-account`) — a redirect gate, not a
  signup screen. Since 2026-08-13 it forwards to `/onboarding` (donor and funder `?type=` to
  `/waitlist`), and `/join` and `/claim` redirect to `/onboarding` at the router.
- `workspaceVerification/WorkspaceVerificationPage.tsx` (route: `/workspace-verification/:nonprofitId`)
- `WorkspaceAccessPendingPage.tsx` (`/access-pending`), `WorkspaceAccessHelpPage.tsx` (`/access-help`)
- `staff/StaffLoginPage.tsx` (mounted by the internal portal)
- `ProtectedRoute.tsx`, `DashboardAccessRoute.tsx`, `AuthNavigationBridge.tsx`, `SecretAccessLock.tsx`, `CommunityAuthModal.tsx` (guards and embedded prompts)

## Internal structure

- `login/` (sections and hooks that compose `LoginPage`: entrance, MFA, recovery, brand showcase)
- `createAccount/` (onboarding state machine, its utils, and the retired create-account route.
  The screens are gone: the chain in `features/onboarding-chain` renders the flow now)
- `workspaceVerification/` (multi-step workspace verification wizard, steps, helpers)
- `staff/` (`StaffLoginPage` and its components and hooks for internal sign-in)
- `shared/` (cross-flow chrome: trust footer, disconnected-system screen, glass styles)

## Imports

Use the barrel: `import { LoginPage, ProtectedRoute } from '@features/auth'`. Do not import deeper than the feature root from other features.

## Related docs

- [`docs/engineering/AUTH_WORKFLOW.md`](../../../docs/engineering/AUTH_WORKFLOW.md)
