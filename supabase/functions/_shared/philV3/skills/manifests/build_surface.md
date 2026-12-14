---
name: build_surface
label: 'Build a form'
goal: 'Build a form you can put in front of people'
version: 1.0.0
tier: balanced
workspace: phil
slash: build-form
approvalClass: read_only
inputs: a view-composing message (a dashboard for ... / an overview of ... / lay out ...)
outputs: 'one surface block on message.blocks, or an abstain'
sources: []
factualClaims: []
allowedCitationKinds: []
sideEffects: []
abstainWhen:
  - the request is not a view-composing intent
  - 'the org has no facts to bind, so every tile would render unresolved'
  - the provider yields no parseable proposal
---

Phil build_surface skill (Edge / Deno runtime).

The "view composer": a `read_only` skill that turns "give me a dashboard for
the canopy program" into a `surface` block, which the client renders through
the surface protocol's component catalog.

It emits DATA, never code. The model chooses which components to arrange and
what to bind them to; it never chooses a colour, a radius or a font, because
appearance lives entirely in `SurfaceRenderer`. That is what lets a surface
composed today still be correct after the design system moves.

─────────────────────────────────────────────────────────────────────────
THE HONESTY RULE, AND WHY IT ABSTAINS
─────────────────────────────────────────────────────────────────────────

Every number in a surface is a BINDING to a fact the port supplied, never a
literal. The prompt says so twice and the schema pushes the same way. So the
failure mode is a tile that renders "Not yet" rather than a tile that renders
a plausible invented figure, and a reader can tell the difference.

With no facts at all the skill ABSTAINS instead of composing. A surface of
entirely unresolved tiles looks like a working dashboard from a distance and
contains nothing, which is worse than saying there is nothing to show yet.

read_only: `commit()` writes nothing. A surface is a view; the only
behaviour it can carry is an `ActionButton` naming an ALREADY REGISTERED
action, executed through the existing governed path, not by rendering.

Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`.
