---
surface: homepage-finance-demo
purpose: Show a nonprofit leader that her governed workspace arrives built across all rooms on one card grid, and let her find her organization or schedule a meeting.
audience: public
status: partial
authority: 'Hero and closing search query `@lib/nonprofitFederatedSearch` (public directory + registry via scout) with no direct Supabase access; workspace, iMessage, and integration demonstrations render curated preview data without backend writes.'
upstream: [dashboard, phil, widgets]
information_budget:
  primary: Nonprofit workspace search and governed-record hero, followed by the 7-room V8 card-grid workspace preview.
  secondary:
    - Role-scoped Text Phil SMS and iMessage threads
    - Integrations and organizational context into one governed record
    - Flat organization pricing, database-enforced security, and AWS-hosted fine-tuned models
  deferred:
    - Account onboarding behind `/onboarding`
    - Discovery scheduling behind `CalendlyContext`
    - Privacy, Terms, and Legal documents behind `/?legal=privacy|terms|legal`
    - Any authenticated workspace write or approval action
---

# simple-landing

The public homepage (`/`): a fixed full-page scroll-spy navbar with the Mind Light lighthouse mark and wordmark, pinned documentary reel hero (`We Service` vertical nonprofit sector carousel and `We are bridging the gap between technology and good will.`), and reversible curtain sheet opening straight into the mounted V8 workspace (`V8SceneRail`, `WorkspaceCardPage`, and `PhilPillBar`) acted over with sample Oak Street Community Center widgets, role-scoped `iMessage` threads, 16-source Integrations & Context inspector, flat organization Pricing, Security & Governance, fine-tuned Gemma 4 31B Multi-LoRA model architecture, and closing search.

## Boundaries

- Search goes through `@lib/nonprofitFederatedSearch` (Mind Light directory + external registry via scout). No direct Supabase access here.
- Picking a result navigates to `/onboarding` with the org in router state (`landingPick`); the onboarding chain owns everything after that.
- Scheduling opens `useCalendly().openCalendly()` from `@contexts/CalendlyContext`.
- Sign-in routes to `/login`.

## Files

- `SimpleNonprofitLanding.tsx` - top-level V8 homepage orchestrator.
- `v8-landing/` - modular sections (`LandingTopNav`, `LandingHeroSection`, `WorkspaceCardGridSection`, `TextPhilIMessageSection`, `IntegrationsContextSection`, `LandingPricingSection`, `LandingSecuritySection`, `LandingModelsSection`, `LandingClosingSection`, `LandingLegalScreen`).
- `components/NonprofitPicker.tsx` - federated nonprofit search box and result list.
- `simpleLandingFlags.ts` - `VITE_SIMPLIFIED_LANDING_FLOW` flag helper.
