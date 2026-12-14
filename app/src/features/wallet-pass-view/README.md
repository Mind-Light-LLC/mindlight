---
surface: wallet-pass-view
purpose: Render a beneficiary or volunteer Mind Light Wallet Pass and walk-up QR check-in card on mobile without requiring a staff workspace login.
audience: public
status: shipped
authority: 'Reads ONLY the sanitized /api/v1/public-pass/:serial payload (first name + last initial, household size, income band, eligible program names, good-through date, and HMAC opaque QR check-in token). Protected or confidential cases return HTTP 403 and never render on a mobile pass.'
reads: [public-pass]
writes: []
upstream: []
downstream: []
information_budget:
  primary: Full-screen Mind Light obsidian-and-gold Wallet Pass card with live scannable walk-up QR check-in code.
  secondary:
    - Pass validity badge (Active, Expired, or Revoked) and good-through date
    - Add to Apple Wallet or save to iPhone Home Screen action
    - Privacy notice confirming zero sensitive household data is stored on the pass
  deferred:
    - iPhone Home Screen and Apple Wallet save instructions inside the Modal sheet
proven_by:
  - 'src/features/wallet-pass-view/VerifyWalletPassPage.test.tsx'
  - 'src/features/wallet-pass-view/LoadedWalletPassCard.test.tsx'
  - 'src/features/wallet-pass-view/publicPassClient.test.ts'
---

# wallet-pass-view

Chromeless mobile pass and walk-up QR check-in surface (`/verify/pass/:platform/:serial`) opened when a beneficiary, volunteer, or coordinator taps a Mind Light Wallet Pass rich card in iMessage.

## Behavior

- Fetches `GET /api/v1/public-pass/:serial` over the same-origin CloudFront `/api/v1/*` proxy.
- Displays only sanitized pass fields (`Maria G.`, household size, income band, program names, good-through date, and signed `mindlight://pass/<serial>?token=<hmac>` QR code).
- Hard-blocks confidential or restricted household/program passes (`403 confidential_case_no_wallet_pass`) and suppresses scannable QR codes on revoked or expired passes.
