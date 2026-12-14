/**
 * The compliance obligation engine.
 *
 * Pure functions over an organization's own data. Nothing here reaches a
 * network, a database, or a model: the verdict has to be reproducible from its
 * inputs, or it is not a verdict a director can defend.
 *
 * Lives under `src/lib/` rather than a feature so that importing one rule does
 * not drag a feature barrel into the consumer's chunk.
 *
 * This barrel carries what is CONSUMED from outside, and nothing else. The
 * thresholds, the date helpers and the ordering are internal to their modules
 * and are tested there directly, so re-exporting them here only grew the
 * dead-code count. Add an export when something outside starts importing it.
 */

export { evaluateFiling, type FilingInput } from './filing.ts';
export { evaluateFundClassification, type FundRow } from './fundClassification.ts';
export {
  evaluateGovernance,
  type BoardMemberRow,
  type GovernanceInput,
  type PolicyAttestation,
  type PolicyKind,
} from './governance.ts';
export {
  bmfFactsFromPayload,
  irsFilingRequirement,
  resolveFiscalYear,
  type IrsBmfFacts,
} from './irsRecord.ts';
export { summarize } from './posture.ts';
export { evaluateRestrictedFunds, type AllocationRow, type GrantRow } from './restrictedFunds.ts';
export type {
  ComplianceDomain,
  CompliancePosture,
  FindingSeverity,
  Obligation,
  ObligationStatus,
} from './types.ts';
