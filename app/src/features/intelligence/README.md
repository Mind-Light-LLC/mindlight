# Intelligence feature

Public-facing marketing and explainer surfaces for Mind Light's intelligence
layer: the Guide route (`Guide.tsx`, `GuideAssistant.tsx`, `guideAssistantModel.ts`),
the Our Data route (`OurData.tsx` plus the `our-data/` visualizations), and the
`PhilLoader` splash.

This feature once also held the inline Phil domain action cards under
`phil/components/`. They were deleted on 2026-08-25: they rendered only when a
turn carried `actionType` matching `DOMAIN_CARD_MAP`, and no edge function has
ever set `actionType` on a Phil response, so the whole surface was unreachable.
Phil's live card path is v3 `cards` (`PhilV3CardRenderer`), which is
server-built, carries citations, and routes through the closed navigate
catalog. Add card surfaces there, not here.

External code imports `PhilLoader` via the `@features/intelligence` barrel
(`index.ts`). Lazy routes under `src/app/routes/` load `Guide`, `OurData`,
and `PhilLoader` directly via their deep paths (route-level code splitting).
