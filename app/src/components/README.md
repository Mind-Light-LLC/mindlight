# Component Directory Guide

> **Rule of thumb:** If you're building something that could be used by _any_ feature, put it in `ui/`. If it belongs to _one specific product area_, put it in that domain folder.

---

## Domain Components (Business Logic + UI)

These components are tied to specific product features. Each directory owns its own local state, API calls, and rendering.

| Directory       | Owner Area                     | Key Files                                                  |
| --------------- | ------------------------------ | ---------------------------------------------------------- |
| `admin/`        | Platform super-admin panel     | `Admin.jsx`, `AdminClaimsReview.jsx`, `CommandCenter.jsx`  |
| `auth/`         | Authentication & identity      | `LoginPage.jsx`, `ProtectedRoute.jsx`, `ResetPassword.jsx` |
| `billing/`      | Stripe billing & subscriptions | `BillingPage.jsx`, `AdminBillingView.jsx`                  |
| `dashboard/`    | Nonprofit dashboard (V2)       | `NonprofitDashboardV2.jsx`, `DashboardRedirect.jsx`        |
| `dashboard/v2/` | Dashboard view modules         | `views/` contains each tab: Grants, Team, Finance, etc.    |
| `events/`       | Event creation & RSVP          | `EventCreator/`, `EventView.jsx`                           |
| `impact/`       | Impact portfolio & metrics     | `ImpactPortfolioView.jsx`                                  |
| `intelligence/` | Phil AI, search, data tools    | `AskPhilButton.jsx`, `MeetPhil.jsx`, `Guide.jsx`           |
| `map/`          | Mapbox discovery map           | `MapView.jsx`, `sidebar/`, `layers/`                       |
| `marketing/`    | Public feature/landing pages   | `Pricing.jsx`, `AboutUs.jsx`, `FAQPage.jsx`, etc.          |
| `nonprofit/`    | Public nonprofit profiles      | `NonprofitDetail.jsx`, `NonprofitIntake.jsx`               |
| `onboarding/`   | New user onboarding flows      | Claim flow, welcome steps                                  |
| `payment/`      | Payment processing UI          | Checkout forms, payment status                             |
| `showcase/`     | Internal component demos       | `ComponentShowcase.jsx`                                    |

## Shared Components (Reusable, No Business Logic)

These components are generic building blocks used across multiple features.

| Directory | What Lives Here             | Examples                                                   |
| --------- | --------------------------- | ---------------------------------------------------------- |
| `ui/`     | Primitive UI components     | Buttons, modals, inputs, tabs, dropdowns                   |
| `common/` | Composite shared components | `Toast.jsx`, `ModuleAccessPrompt.tsx`, `GroupedTabNav.jsx` |
| `layout/` | App shell components        | `Navbar.jsx`, `Footer.jsx`, `Homepage.jsx`, `NotFound.jsx` |
| `legal/`  | Legal & compliance UI       | `CookieConsentBanner.jsx`, legal page templates            |
| `modals/` | Full-screen modal flows     | `ClaimNonprofitModal/`                                     |
| `shared/` | Cross-cutting utilities     | `ViewErrorBoundary.jsx`, `ScrollToTop.jsx`, `Contact.jsx`  |

> **Note on `common/` vs `shared/` vs `ui/`:** These will be consolidated into `ui/` in a future refactor sprint. For now, check all three when looking for a reusable component.

## Dashboard V2 View Structure

The dashboard is the most complex part of the app. Each "tab" is a self-contained view:

```
dashboard/v2/views/
├── AuditLogViewer.jsx          ← Immutable audit trail
├── GrantsView.jsx              ← Grant discovery + workspace
│   ├── grants/tabs/            ← DiscoveryTab, CalendarTab, etc.
│   ├── grants/components/      ← GrantDetailModal, ApplicationWizard
│   └── grants/hooks/           ← useGrantsLogic
├── FinancialCommandCenter/     ← Revenue, expenses, Plaid integration
├── PhilAISettings.jsx          ← AI agent configuration
├── SecurityCompliance.jsx      ← MFA, compliance docs, sovereignty
├── team/                       ← Team management, chat, governance
│   ├── ChatSubtab.jsx
│   ├── GovernanceSubtab.jsx
│   └── chat/                   ← MessageList, FileSelectionModal
├── campaigns/                  ← Campaign builder + document editor
├── donors/                     ← Donor CRM + newsletter builder
└── programs/                   ← Program management + wizard
```

## Naming Conventions

| Pattern                    | Example                        | When                                  |
| -------------------------- | ------------------------------ | ------------------------------------- |
| `PascalCase.jsx`           | `BillingPage.jsx`              | React components                      |
| `camelCase.js`             | `useGrantsLogic.js`            | Hooks, utilities, constants           |
| `index.js` / `index.jsx`   | `ClaimNonprofitModal/index.js` | Barrel exports for complex components |
| `*.test.js` / `*.test.jsx` | `formatters.test.js`           | Tests (co-located with source)        |

## Adding a New Feature

1. **Create directory** in the appropriate domain folder
2. **Break into sub-components** if the main file exceeds ~300 lines
3. **Extract hooks** into `hooks/` (local or `src/hooks/` if reusable)
4. **Co-locate tests** — `MyComponent.test.jsx` next to `MyComponent.jsx`
5. **Add route** in `src/routes.jsx`
6. **Run `/spatial_ui_audit`** (or `scripts/audit/spatial_ui_audit.cjs`) if you're adding floating/overlaid map UI
