# White-glove onboarding console

Platform-admin surface at `/admin/white-glove`: find a nonprofit, prepare its
workspace server-side, and invite the real user in one motion.

## Flow

1. **Find** an org via `adminApi.searchNonprofitsByName` (admin RLS
   short-circuit shows unclaimed directory orgs too).
2. **Enrich**: `nonprofitEnrichmentApi.runDeepEnrichment` pulls 990 finances,
   builds the Wave 2 onboarding docs, and grounds Phil.
3. **Seed**: `intelligenceApi.philStagedWebsiteImport` preview then execute
   crawls the org's site and creates program + campaign drafts. The edge gate
   (`phil-staged-runtime` website-import) admits platform admins via
   `userCanAccessNonprofit` so seeding works on not-yet-claimed orgs.
4. **Invite**: `adminApi.sendTeamInvitation` emails a `/join?token=` link. The
   invitee accepts through `InviteAcceptFlow` (features/onboarding-chain) and
   lands in the prepared workspace with no approval wait.

Each step reports its own live status in the console; a partial failure never
fakes success and never blocks the remaining steps.

## Files

- `WhiteGloveRoute.tsx`: page shell; the route itself is mounted in
  `src/app/routes/protectedProductRoutes.tsx` behind
  `withProtectedRoute(..., 'platform_admin')`.
- `WhiteGloveConsole.tsx`: the interactive console.
- `whiteGloveOrchestration.ts`: the step runner (pure orchestration, no UI).

Import only via the `@/features/white-glove` barrel.
