# Surfaces

Renders a generated screen described by the [surface protocol](../../lib/surfaceProtocol/index.ts).

## The one idea

A generated surface travels as **data referencing a catalog of trusted
components**, never as code. Same principle as Google's A2UI, scoped to this
product's vocabulary instead of a general one.

That trade is deliberate. A small catalog is far more reliable for a model to hit
than a general-purpose one, and the cost is that the catalog is a hard ceiling:
if a program needs an interaction we have no component for, a human adds the
component first. No amount of prompting produces it.

## Why the renderer matters more than it looks

Every colour, radius and spacing lives here, and none of it lives in the
descriptor. Consequences worth stating:

- A surface composed months ago is correct in **both scenes** today, because the
  renderer reads the theme tokens and the generator never saw a hex value.
- Moving the design system moves every previously generated surface with it.
- A compromised generator can produce an ugly arrangement and nothing worse. It
  cannot express behaviour, only layout.

The switch over the catalog is exhaustive and has no markup-rendering default.
`SurfaceRenderer.test.tsx` walks `CATALOG_COMPONENT_NAMES` and fails if the
catalog declares a component this file does not draw, because a descriptor that
validates and then renders nothing is the worst of both worlds.

## Boundaries

- Import via `@features/surfaces`.
- Protocol logic belongs in `src/lib/surfaceProtocol`, which is pure and has no
  DOM dependency, so the same descriptor can be walked by something that is not
  a screen.
- `ActionButton` only carries a registered action id. A button cannot invent
  behaviour, and this component never receives a function from a descriptor.
