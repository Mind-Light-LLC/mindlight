/**
 * Phil public surface: strategy skills (grant playbook, strategize and the cognize-outcomes
 * seam). Split out of `../mod.ts`, which re-exports it in place; the lists and comments are
 * verbatim and the module specifiers only gained a `../`.
 */

// Grant-writing playbook (the Phil analog of a skill): the pure type surface +
// bounded, guardrail-wrapped inject helper + the skill-event helper that rides the
// EXISTING onToolEvent / AwareToolEvent seam. The aware loop appends the serialized
// playbook AFTER the task rules as a subordinate preference; an absent / blank
// playbook degrades to today's behavior. The REAL load port (createGrantPlaybookPort)
// lives under phil/lib/ (like perceivePort.ts), so it is NOT re-exported here.
export {
  buildGrantPlaybookSkillEvent,
  GRANT_PLAYBOOK_CAPS,
  GRANT_WRITING_PLAYBOOK_SLUG,
  GRANT_WRITING_SKILL_TOOL_NAME,
  serializeGrantPlaybook,
  shouldInjectGrantPlaybook,
} from '../skills/grantPlaybook.io.ts';
export type { GrantPlaybook, GrantPlaybookPort } from '../skills/grantPlaybook.io.ts';

// Domain skills (read-only proactive strategist; injectable perceive + cognize ports).
// The cognize port lives under phil/lib/ (like perceivePort.ts), so it is NOT
// re-exported here; the skill consumes the CognizePort interface, declared in and
// exported from strategize.io.ts (and implemented by createCognizePort in the lib).
export { createStrategizeSkill, type CreateStrategizeSkillOptions } from '../skills/strategize.ts';
export {
  boundStrategyText,
  buildStrategyContext,
  indexStrategyCitations,
  matchesStrategizeIntent,
  parseStrategizeReply,
  resolveActionDrivers,
  serializeStrategyContext,
  STRATEGIZE_CAPS,
  stripUncitedSuggestions,
  summarizeOutlook,
} from '../skills/strategize.io.ts';
export type {
  CognizePort,
  CognizeSnapshotSource,
  KeyPrediction,
  StrategicOutlook,
  StrategizePerceived,
  StrategizePerceivePort,
  StrategyAnswer,
  StrategyConfidence,
  StrategyContext,
  StrategyContextEntry,
  StrategyDataSufficiency,
  StrategyPredictionLine,
  StrategyRiskLevel,
  StrategySuggestionLine,
  SuggestedAction,
} from '../skills/strategize.io.ts';
export {
  abstainOnEmptySnapshot,
  STRATEGIZE_GOLDEN_CASES,
  type StrategizeGoldenCase,
  suggestFromSnapshot,
} from '../skills/strategizeGoldenCases.ts';

// Cognize-outcomes (slice 11, learn): the PURE verified-outcome read seam. The
// closed `(action_kind, divergence.kind) -> prior` table, the pure mapper that
// reuses the shipped `outcomeFeedbackToObservations` adapter (no duplicate
// posterior math), and the bounded caps. The `CognizeOutcomeSource` interface is
// declared here and consumed by the cognize port. The outcome source PORT
// (`createOutcomeSourcePort`) lives under `phil/lib/` like `cognizePort.ts`, so
// it is NOT re-exported from the spine; deps.ts imports it from the lib directly.
export {
  mapFeedbackRowsToObservations,
  OUTCOME_PRIOR_MAP,
  OUTCOME_SOURCE_CAPS,
  resolveOutcomePrior,
} from '../skills/cognizeOutcomes.io.ts';
export type { CognizeOutcomeSource, OutcomePriorMapEntry } from '../skills/cognizeOutcomes.io.ts';
