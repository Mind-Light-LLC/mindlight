# Map (retired product surface)

> **Retired product surface (`D-2026-11-13a`):** The Discovery Map (`public_face`) and Giving Map were removed from active product scope in [`docs/product/PRODUCT_DEFINITION.md`](../../../docs/product/PRODUCT_DEFINITION.md). Reachable modules here remain only while imported elsewhere in the app (`D-2026-09-28b`); do not add new product work here.

## Entry points

- `DiscoveryMapShell.tsx` (route: `/map`, also `/donormap` redirects here)
- `views/DiscoveryMapWorkspaceView/` (embedded workspace surface for dashboards and profile sheets)
- `components/DiscoveryMapBackdrop.tsx`, `components/TrustGlanceChips.tsx` (re-exports for cross-feature use)

## Internal structure

- `components/` (canvas, controls, zoom dial, mode toggle, floating search, search panel, hover preview, result card, watch overlay, auth button, Phil orb and prompts, org avatar, trust chips, backdrop)
- `hooks/` (`useDiscoveryMapModel`, `usePublicMapFeed`, marker layout and viewport hooks, hover state, IP and user geolocation, local affinity, spin loop, viewport fade)
- `utils/` (marker manifest and collision rules, marker layout invariants, category catalog, geographic scope and filters, globe math, Mapbox dark style, marker avatar, public map feed, US state centers, panning refresh, logo upload)
- `constants/` (Mind Light video partners list)
- `views/` (`DiscoveryMapWorkspaceView` for in-dashboard embedding)
- `types.ts`, `utils.ts`, `discoveryCoverageCopy.ts` (shared types, helpers, and hero/map copy)

## Imports

Use the barrel: `import { DiscoveryMapShell, useDiscoveryMapModel } from '@features/map'`. Do not import deeper than the feature root from other features.

## Related docs

- [`docs/product/PRODUCT_DEFINITION.md`](../../../docs/product/PRODUCT_DEFINITION.md)
