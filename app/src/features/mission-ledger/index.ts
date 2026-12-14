/**
 * @module features/mission-ledger
 *
 * Mission Ledger Feature Module — Public API
 * ───────────────────────────────────────────────────────────────
 * Three surfaces:
 *
 *   1. `MissionLedgerView`         Read-only render against the UI fixture
 *                                  shape (used by the dev harness + tests).
 *   2. `MissionLedgerEditingView`  Editing-enabled view that takes the live
 *                                  DB-shaped snapshot and wires through the
 *                                  `missionLedger` domain module. Renders
 *                                  inline revision history per section.
 *   3. `MissionLedgerReviewFlow`   "Review your starter Ledger" flow used
 *                                  after the bootstrapper produces a draft;
 *                                  per-row Keep/Edit/Discard, bulk accept,
 *                                  source-attribution badges.
 *
 * Boundary: consumers must import only from this barrel. Deep imports
 * from `./fixtures/`, `./editors/`, `./reviewFlow/`, etc. are not part of
 * the public contract.
 */

export { MissionLedgerView } from './MissionLedgerView';
export type { MissionLedgerViewProps, MissionLedgerViewerRole } from './MissionLedgerView';

// ── Editing surface (Sprint 1.4) ────────────────────────────────────────────
export { MissionLedgerEditingView } from './MissionLedgerEditingView';
export type {
  MissionLedgerEditingSnapshot,
  MissionLedgerEditingViewProps,
} from './MissionLedgerEditingView';

export { useMissionLedgerEditing } from './hooks/useMissionLedgerEditing';
export type {
  LedgerSectionKey,
  UseMissionLedgerEditing,
  UseMissionLedgerEditingOptions,
  UseMissionLedgerEditingState,
} from './hooks/useMissionLedgerEditing';

export { RevisionHistoryPanel } from './components/RevisionHistoryPanel';
export type { RevisionHistoryPanelProps } from './components/RevisionHistoryPanel';

export {
  AspirationsReadout,
  MissionReadout,
  PillarsReadout,
  VoiceReadout,
} from './components/SectionReadouts';

// ── Review-flow surface (Sprint 1.2) ────────────────────────────────────────
export { MissionLedgerReviewFlow } from './MissionLedgerReviewFlow';
export type { MissionLedgerReviewFlowProps } from './MissionLedgerReviewFlow';

/**
 * Route surface at `/mission-ledger/:nonprofitId/review`. Loads the live
 * Ledger, composes a starter from public data when it finds none, and renders
 * the review flow above. This is the mount the review flow lacked from Sprint
 * 1.2 until 2026-08-26.
 */
export { MissionLedgerReviewRoute } from './MissionLedgerReviewRoute';
export { useMissionLedgerReview } from './hooks/useMissionLedgerReview';
export type {
  MissionLedgerReviewPhase,
  UseMissionLedgerReview,
} from './hooks/useMissionLedgerReview';
export { toReviewSnapshot, isEmptyLedger } from './reviewFlow/toReviewSnapshot';
export type { LedgerRowSet } from './reviewFlow/toReviewSnapshot';

// Review-flow primitives are exported for downstream callers and the
// Wave 2 visual harness. Sprint 1.4 narrows this surface once the
// component owns the canonical layout — the section components are
// listed here today so design + product can render them in isolation.
export { SourceAttributionBadge } from './reviewFlow/SourceAttributionBadge';
export type { SourceAttributionBadgeProps } from './reviewFlow/SourceAttributionBadge';
export type {
  AspirationEditPatch,
  AspirationReviewState,
  BulkAcceptStatus,
  MissionEditPatch,
  MissionReviewState,
  PillarEditPatch,
  PillarReviewState,
  ReviewDecision,
  ReviewFlowState,
  ReviewKind,
  ReviewableAspiration,
  ReviewableMission,
  ReviewablePillar,
  ReviewableVoiceProfile,
  VoiceProfileEditPatch,
  VoiceProfileReviewState,
} from './reviewFlow/reviewFlowTypes';

export type {
  MissionLedgerAspiration,
  MissionLedgerAspirationStatus,
  MissionLedgerAttribution,
  MissionLedgerMission,
  MissionLedgerPillar,
  MissionLedgerSnapshot,
  MissionLedgerSource,
  MissionLedgerSourceClass,
  MissionLedgerVoiceProfile,
} from './fixtures/missionLedgerFixture';

// Fixtures are re-exported for the dev harness + visual review. They are
// safe to import from this barrel because they have no runtime side effects
// and only depend on TS types.
export {
  emptyMissionLedgerFixture,
  populatedMissionLedgerFixture,
  reviewFlowMixedSourcesFixture,
} from './fixtures/missionLedgerFixture';
