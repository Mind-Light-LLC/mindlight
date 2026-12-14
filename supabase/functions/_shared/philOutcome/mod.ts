/**
 * Phil outcome contract (Edge / Deno barrel).
 *
 * Public entry for Wave 0 of the continual learning loop: the outcome event
 * shape, the verification-weighted feedback shape, the request validator, and
 * the predicted-vs-actual grader (divergence math + weight table).
 *
 * DUPLICATION IS INTENTIONAL. The type shapes are mirrored in
 * `src/types/philOutcome.ts`. No cross-runtime import.
 */

export type {
  Divergence,
  DivergenceKind,
  OutcomeActionKind,
  PhilActionOutcomeEvent,
  PhilPredictionFeedback,
  RecordOutcomeInput,
  SourceAttribution,
  VerificationLevel,
} from './types.ts';

export { validateRecordOutcomeInput } from './types.ts';

export {
  buildFeedbackRow,
  computeDivergence,
  inferDivergenceKind,
  LEARNING_WEIGHT_BY_LEVEL,
  learningWeightForLevel,
} from './grader.ts';

export type { GrantDecisionEvent } from './grantCorroboration.ts';

export {
  buildGrantCorroborationInput,
  DECIDED_GRANT_STATUSES,
  isDecidedGrantStatus,
} from './grantCorroboration.ts';
