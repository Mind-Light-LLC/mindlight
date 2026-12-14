/**
 * Phil public surface: grant and mission skills (review, submit, outcome, mission seed and
 * edit, plus the approve and approval entrypoint actions). Split out of `../mod.ts`, which
 * re-exports it in place; the lists and comments are verbatim and the module specifiers only
 * gained a `../`.
 */

// Domain skills (read-only review; injectable DB port, live citation re-resolution).
export {
  createGrantReviewSkill,
  type CreateGrantReviewSkillOptions,
} from '../skills/grantReview.ts';
export {
  buildBlockers,
  buildDeterministicSuggestions,
  buildReviewQuestions,
  clampRatio,
  computeCoverage,
  deriveReadiness,
  isDecidedStatus,
  matchesGrantReviewIntent,
  NEEDS_REVIEW_RATIO,
  READY_RATIO,
  refToCitation,
} from '../skills/grantReview.io.ts';
export type {
  GrantReviewCoverage,
  GrantReviewInput,
  GrantReviewPort,
  GrantReviewReadout,
  GrantReviewRow,
  ReviewAnswerValue,
  ReviewBlocker,
  ReviewEvidenceRef,
  ReviewQuestion,
} from '../skills/grantReview.io.ts';

// Domain skills (write; governed + audited submit through the injectable DB port).
export { createGrantSubmitSkill, matchesGrantSubmitIntent } from '../skills/grantSubmit.ts';
export {
  evaluateSubmitGate,
  isApproved,
  isDecided,
  renderSubmitText,
  SUBMITTED_STATUS,
} from '../skills/grantSubmit.io.ts';
export type {
  GrantSubmitInput,
  GrantSubmitPort,
  GrantSubmitRow,
  GrantSubmitWritePayload,
  GrantSubmitWriteResult,
  SubmitGateDecision,
} from '../skills/grantSubmit.io.ts';

// Domain skills (write; governed + audited decision record through the injectable DB port).
// commits_on_approve: the loop STAGES it; the entrypoint `grant_outcome` action writes.
// MONEY-SAFE BY CONSTRUCTION: the write payload's decision status is 'declined' | 'submitted'
// only, so 'awarded' (the value that fires the money trigger) is unrepresentable.
export {
  createGrantOutcomeSkill,
  matchesGrantOutcomeIntent,
  OUTCOME_AWARDED_CLAIM_KEY,
} from '../skills/grantOutcome.ts';
export {
  evaluateOutcomeGate,
  isDecidedStatus as isOutcomeDecidedStatus,
  normalizeProgramOutcomes,
  OUTCOME_STATUS_DECLINED,
  OUTCOME_STATUS_FUNDED_UNCHANGED,
  outcomeDecisionStatus,
  outcomeSourceAttribution,
  renderOutcomeText,
} from '../skills/grantOutcome.io.ts';
export type {
  GrantOutcomeConfirmedInput,
  GrantOutcomeInput,
  GrantOutcomeKind,
  GrantOutcomeMetricInput,
  GrantOutcomePort,
  GrantOutcomeProgramRow,
  GrantOutcomeRow,
  GrantOutcomeWritePayload,
  GrantOutcomeWriteResult,
  OutcomeDecisionStatus,
  OutcomeGateDecision,
} from '../skills/grantOutcome.io.ts';
export {
  abstainWhenNotSubmitted,
  GRANT_OUTCOME_GOLDEN_CASES,
  type GrantOutcomeGoldenCase,
  recordDeclinedWhenSubmitted,
  recordFundedWhenSubmitted,
} from '../skills/grantOutcomeGoldenCases.ts';

// Domain skills (write; governed + audited Mission Ledger seed through the injectable
// content-table port). commits_on_approve: the loop STAGES it; the entrypoint
// `mission_seed` action writes. The port writes the Ledger CONTENT tables (firing the
// SECURITY DEFINER revision trigger); there is NEVER a direct mission_ledger_revisions
// INSERT. Every seeded field cites a `foundation` (990-PF) or `user` source.
export {
  createMissionSeedSkill,
  matchesMissionSeedIntent,
  userContextFromMessageText,
} from '../skills/missionSeed.ts';
export {
  boundSeedField,
  boundSeedText,
  collectSeedCitations,
  countSeededFields,
  decodeSeedPayload,
  draftActionToSeedPayload,
  evaluateSeedSource,
  foundationCitation,
  hasOrgRecordText,
  hasUserContext,
  MISSION_SEED_KIND,
  orgRecordCitation,
  payloadToSeedDraftAction,
  PHIL_V3_SOURCE_SYSTEM,
  renderSeedText,
  seedAbstainReason,
  userCitation,
} from '../skills/missionSeed.io.ts';
export type {
  FoundationSourceRow,
  MissionSeedContext,
  MissionSeedDraftPayload,
  MissionSeedInput,
  MissionSeedPort,
  MissionSeedWriteResult,
  OrgSeedRecord,
  SeededAspiration,
  SeededField,
  SeededMission,
  SeededPillar,
  SeededVoice,
  SeedGateDecision,
} from '../skills/missionSeed.io.ts';
export {
  GOLDEN_FOUNDATION_ROW,
  MISSION_SEED_GOLDEN_CASES,
  type MissionSeedGoldenCase,
  seedAbstainNoSource,
  seedFromFoundation,
} from '../skills/missionSeedGoldenCases.ts';

// Domain skills (write; governed + audited Mission Ledger single-field edit through
// the injectable content-table port). commits_on_approve: the loop STAGES it; the
// entrypoint `mission_edit` action writes. SINGLE-FIELD BY CONSTRUCTION: the write
// payload names exactly one field and cannot carry a second field or a forged
// source_system / updated_by. A write is gated on a rationale + >= 1 source, and a
// contradiction-without-override abstains.
export { createMissionEditSkill, matchesMissionEditIntent } from '../skills/missionEdit.ts';
export {
  boundEditText,
  buildEditPayload,
  contradictsRecentRevision,
  editAbstainReason,
  evaluateEditGate,
  hasSourceCitation,
  isMissionEditSection,
  MISSION_EDIT_KIND,
  MISSION_EDIT_SECTIONS,
  PHIL_V3_EDIT_SOURCE_SYSTEM,
  priorFieldValue,
  renderEditText,
} from '../skills/missionEdit.io.ts';
export type {
  EditGateDecision,
  MissionEditCurrent,
  MissionEditInput,
  MissionEditPort,
  MissionEditSection,
  MissionEditWritePayload,
  MissionEditWriteResult,
  RecentRevision,
} from '../skills/missionEdit.io.ts';
export {
  editAbstainOnContradiction,
  editWithRationale,
  MISSION_EDIT_GOLDEN_CASES,
  type MissionEditGoldenCase,
} from '../skills/missionEditGoldenCases.ts';

// The human approval gate (NOT a skill: an audited entrypoint action, never routed).
export { renderApproveText } from '../skills/grantApprove.io.ts';
export type {
  GrantApproveInput,
  GrantApprovePort,
  GrantApproveResult,
} from '../skills/grantApprove.io.ts';

// The Review-and-Approval sign-off insert (NOT a skill: an audited entrypoint action,
// never routed). Hand-mirrors the LAM single-source payload type. Append-only,
// non-idempotent; distinct from the column-stamp grant_approve gate above.
export { renderApprovalText } from '../skills/grantApproval.io.ts';
export type {
  GrantApprovalDecision,
  GrantApprovalInput,
  GrantApprovalPayload,
  GrantApprovalPort,
  GrantApprovalResult,
  GrantApprovalReviewerRole,
} from '../skills/grantApproval.io.ts';
