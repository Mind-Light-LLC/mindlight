/**
 * @module features/white-glove
 *
 * Platform-admin white-glove onboarding console: find a nonprofit, prepare its
 * workspace server-side (deep enrichment + website-import seeding of programs
 * and campaigns), and invite the real user (instant-join). Mounted at
 * /admin/white-glove, platform-admin gated.
 *
 * Mount the route via @/features/white-glove only; do not deep-import files
 * from this folder outside the feature.
 */

export { default as WhiteGloveRoute } from './WhiteGloveRoute';
export { default as WhiteGloveConsole } from './WhiteGloveConsole';
export {
  initialWhiteGloveSteps,
  runWhiteGlovePrep,
  type WhiteGlovePrepParams,
  type WhiteGlovePrepResult,
  type WhiteGloveStepState,
} from './whiteGloveOrchestration';
