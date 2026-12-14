/**
 * @module features/mission-ledger/reviewFlow/types
 *
 * Local-state types for the Sprint 1.2 review flow. These shapes are
 * intentionally client-side only. The backend wiring (writing accepted
 * rows back to the Ledger, archiving discarded rows, persisting per-row
 * edits) lands in Sprint 1.4. Until then, the review-flow component
 * owns this state in memory and discards it on unmount.
 */
import type {
  MissionLedgerAspiration,
  MissionLedgerMission,
  MissionLedgerPillar,
  MissionLedgerVoiceProfile,
} from '../fixtures/missionLedgerFixture';

/**
 * Per-row review decision. `pending` is the initial state; the admin
 * moves a row through Keep / Edit / Discard. Bulk Accept treats any
 * `pending` row as if it had been Kept.
 */
export type ReviewDecision = 'pending' | 'kept' | 'edited' | 'discarded';

/**
 * Which Ledger section a reviewable row belongs to. Maps 1:1 to the
 * sections rendered in `MissionLedgerView`. We use a discriminated
 * union so the per-section row state can stay strongly typed without
 * collapsing to a generic `Record<string, unknown>` blob.
 */
export type ReviewKind = 'mission' | 'pillar' | 'aspiration' | 'voiceProfile';

/**
 * Patch payload for an edited row. Only the fields the user can change
 * in Wave 2 appear here. Sprint 1.4 expands this to the full insert
 * shape from `src/api/domains/missionLedger.ts`.
 */
export interface MissionEditPatch {
  statement: string | null;
  narrative: string | null;
}

export interface PillarEditPatch {
  name: string;
  summary: string;
}

export interface AspirationEditPatch {
  headline: string;
  horizon: string | null;
}

export interface VoiceProfileEditPatch {
  toneDescriptors: string[];
  doExamples: string[];
  dontExamples: string[];
}

/**
 * Per-row review state. The `decision` drives the badge in the UI and
 * the bulk-accept logic; `editPatch` is only set when the row has been
 * edited locally (decision === 'edited').
 */
export interface ReviewRowState<Kind extends ReviewKind, Patch> {
  kind: Kind;
  /**
   * Stable id of the underlying row. Mission and voice profile have
   * exactly one row per org so we hardcode the synthetic ids
   * `'mission'` and `'voiceProfile'`; pillars and aspirations use
   * their real UUIDs.
   */
  rowId: string;
  decision: ReviewDecision;
  editPatch: Patch | null;
}

export type MissionReviewState = ReviewRowState<'mission', MissionEditPatch>;
export type PillarReviewState = ReviewRowState<'pillar', PillarEditPatch>;
export type AspirationReviewState = ReviewRowState<'aspiration', AspirationEditPatch>;
export type VoiceProfileReviewState = ReviewRowState<'voiceProfile', VoiceProfileEditPatch>;

/**
 * Bulk-accept lifecycle. `idle` is the default; `confirming` shows a
 * confirmation step inline; `accepted` is a terminal state for Wave 2
 * (Sprint 1.4 replaces this with a real network call).
 */
export type BulkAcceptStatus = 'idle' | 'confirming' | 'accepted';

export interface ReviewFlowState {
  mission: MissionReviewState | null;
  pillars: Record<string, PillarReviewState>;
  aspirations: Record<string, AspirationReviewState>;
  voiceProfile: VoiceProfileReviewState | null;
  bulkAcceptStatus: BulkAcceptStatus;
}

/**
 * Row-shaped union used by the section components. Decoupling the
 * snapshot row from the local review state keeps the public API of
 * the section components small (one prop, not three).
 */
export type ReviewableMission = {
  kind: 'mission';
  row: MissionLedgerMission;
  state: MissionReviewState;
};

export type ReviewablePillar = {
  kind: 'pillar';
  row: MissionLedgerPillar;
  state: PillarReviewState;
};

export type ReviewableAspiration = {
  kind: 'aspiration';
  row: MissionLedgerAspiration;
  state: AspirationReviewState;
};

export type ReviewableVoiceProfile = {
  kind: 'voiceProfile';
  row: MissionLedgerVoiceProfile;
  state: VoiceProfileReviewState;
};
