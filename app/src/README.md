# `src/` Architecture Guide

Single Vite + React 18 + TypeScript application tree for Mind Light (`mindlight.studio`). The same source tree builds both the public product and the internal operations shell (`VITE_DEPLOY_TARGET=internal`), diverging at runtime through route guards and capability checks.

## Directory Topology

```text
src/
├── app/               Application shell, provider stack, query client, and route trees
│   ├── routes/        Public, authenticated, and workspace route definitions
│   └── shell/         Top-level shell chrome and layout wrappers
├── api/               Data-access boundary (@api barrel)
│   └── domains/       Domain modules (grants, donors, financials, intelligence, nonprofits, ...)
├── components/        UI layer
│   └── ui/            Canonical shared primitives, workspace chrome, and stencils (@components/ui)
├── config/            Static application, navigation, and route-theme configuration
├── contexts/          React context providers (auth, profile, workspace capabilities, Phil, theme)
├── features/          Product feature modules (the primary unit of domain organization)
│   └── <feature>/
│       ├── index.ts   Sole public barrel for cross-feature imports (@features/<feature>)
│       └── README.md  Feature scope and module map
├── hooks/             Cross-feature React hooks
├── i18n/              Internationalization and locale direction providers
├── lib/               Pure domain engines, surface protocol, auth/realtime helpers, and adapters
├── pages/             Top-level route entry pages
├── styles/            Design tokens, color ramps, glass tiers, and typography scales (@styles/tokens)
├── types/             Generated Supabase schema types (src/types/supabase.ts) and shared contracts
└── utils/             Pure formatting and general-purpose helpers
```

## Architectural Boundaries (`structure:gate`)

The structural ratchet (`npm run structure:gate`, backed by `scripts/audit/structure_contract.mjs` and `config/baselines/.structure-baseline.json`) enforces five hard boundaries across `src/`:

1. **Feature Barrels (`src/features/<name>/index.ts`):** Every feature directory must contain an `index.ts` barrel and a `README.md`. Cross-feature imports must resolve through `@features/<name>` and never reach into another feature's internal subdirectories. Keep barrel surfaces tight: re-export only runtime symbols and TypeScript types that external callers actually consume so dead exports do not accumulate in `npm run knip:gate`.
2. **Data-Access Boundary (`src/api/domains/`):** Feature components and hooks never import `@lib/supabaseClient` directly. All database reads, RPCs, and audited writes go through `@api` (`src/api/domains/*`). Only `src/api/**` and the dedicated transport owners (`src/lib/auth/` and `src/lib/realtime/`) may import `@lib/supabaseClient`.
3. **Shared UI Placement (`src/components/ui/`):** `src/components/ui/` is the sole home for new domain-agnostic UI primitives and workspace stencils (`src/components/ui/stencils/`). Adding new files under legacy `src/components/` subdirectories outside `ui/` (including `src/components/intelligence/`) fails `structure:gate`. Feature-specific UI belongs inside `src/features/<name>/`.
4. **Application Shell & Routing (`src/app/`):** `AppProviders.tsx` composes the global provider stack, `AppContent.tsx` and `src/app/routes/` own route resolution, and `src/app/shell/` owns top-level frame chrome.
5. **Workspace & Capability State (`src/contexts/`):** React Context is the global state layer:
   - `AuthContext.tsx` and `UserProfileContext.tsx` own session identity and user profile state.
   - `WorkspaceContext.tsx` evaluates organization plan tiers, member roles, permissions, and dark capability gates.
   - `WorkspaceDataContext.tsx` and `src/lib/realtime/` coordinate live workspace data invalidation.
   - `PhilAssistantContext.tsx` and `PhilConversationsContext.tsx` manage Phil dock and conversation state.

## Code Quality & Modularity Invariants

- **File Size Budget (`npm run modularity:gate`):** Keep `src/` files near 300 effective lines and strictly below the 400-line hard cap. Split growing views into focused subcomponents, pure model modules, and hooks.
- **Dead-Code Ratchet (`npm run knip:gate`):** Unused files, unused value exports, and unused exported TypeScript types are tracked in `config/baselines/.knip-baseline.json`. Counts may only ratchet down.
- **Strict TypeScript (`npm run typecheck:gate`):** Never use `any`. Narrow `unknown` at boundaries and derive persistence types from `src/types/supabase.ts`.

## Local Development & Verification

```bash
# Start local dev server (from repository root)
npm run dev                  # Public website + workspace (https://localhost:5173)
npm run dev:http             # Plain HTTP fallback (http://localhost:5173)
npm run dev:internal         # Internal operations shell

# Fast structural and type verification
npm run structure:gate       # Enforce feature barrels, @api boundary, and ui/ placement
npm run modularity:gate      # Enforce 300/400 effective-line budgets
npm run knip:gate            # Enforce zero new unused files, exports, or types
npm run typecheck:gate       # TypeScript compiler verification
npm run test:changed         # Vitest unit tests for changed modules
```

## Related Documentation

- [Codebase Structure Contract](../docs/engineering/CODEBASE_STRUCTURE.md)
- [System Map](../docs/SYSTEM_MAP.md)
- [API Layer Guide](./api/README.md)
- [Component Directory Guide](./components/README.md)
- [Context Providers Guide](./contexts/README.md)
