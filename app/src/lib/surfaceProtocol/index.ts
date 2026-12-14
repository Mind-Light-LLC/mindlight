/**
 * Surface protocol v1 — Mind Light's own take on agent-driven UI.
 *
 * A generated screen travels as DATA that references a client-held catalog of
 * trusted components, never as code. Same principle as Google's A2UI, scoped to
 * this product's vocabulary rather than a general one, which is a deliberate
 * trade: a smaller catalog is far more reliable for a model to hit, at the cost
 * of only being able to express things we have components for.
 *
 * Three files, three jobs:
 *   catalog.ts     what may be drawn, and the prompt text derived from it
 *   descriptor.ts  the wire format, and the validator that guards the renderer
 *   renderer       maps a validated descriptor onto our own components
 *
 * The renderer lives in `src/features/surfaces` because it is React; everything
 * here is pure and testable without a DOM, which also means the same descriptor
 * can be walked by something that is not a screen at all.
 */
export {
  SURFACE_CATALOG,
  CATALOG_COMPONENT_NAMES,
  catalogAsPromptSpec,
  isCatalogComponent,
  type CatalogComponentName,
  type CatalogEntry,
} from './catalog';

export {
  SURFACE_PROTOCOL_VERSION,
  parseSurfaceDescriptor,
  resolveBinding,
  flattenFromRoot,
  type SurfaceDescriptorV1,
  type SurfaceNodeV1,
} from './descriptor';
