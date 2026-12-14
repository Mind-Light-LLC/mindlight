---
surface: verify-phone
purpose: Verify a visitor's mobile number once so Phil's Photon iMessage line recognizes their phone and routes them to Messages or their workspace.
audience: public
status: shipped
authority: "No private org data is read. Phone verification runs through the `verify-phone` Edge function (`intent: 'public-imessage'`), registers the verified E.164 phone on Phil's Photon iMessage line, and routes to `imessage:`, `/login?prompt=email`, or `/onboarding?phone=...&verified=1`."
reads: []
writes: [verify-phone]
upstream: []
downstream: [public-login, onboarding]
information_budget:
  primary: Two-step mobile phone verification card (enter phone, confirm 6-digit code).
  secondary:
    - Open iMessage with Phil after verification
    - Continue to workspace sign-in or account creation
  deferred:
    - Workspace onboarding details behind `/onboarding`
proven_by:
  - 'src/features/verify-phone/TextPhilVerifyPage.test.tsx'
  - 'src/features/verify-phone/philImessage.test.ts'
---

# verify-phone

Dedicated split-screen mobile verification page (`/verify-phone`) for connecting with Phil over iMessage.

## Behavior

- Step 1 formats US and international phone numbers live, sends a 6-digit verification code via `verify-phone` (`intent: 'public-imessage'`), and starts a 50-second resend cooldown.
- Step 2 verifies the 6-digit code, registers the verified number on Phil's shared Photon iMessage line, and links to `imessage:` plus either `/login?prompt=email` (existing account) or `/onboarding?phone=...&verified=1&source=homepage-imessage`.
- Chromeless via `src/app/shell/routeShell.ts` (`isLoginPage`).
