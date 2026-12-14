import { useCallback, useMemo, useReducer } from 'react';

import type { MissionLedgerSnapshot } from '../fixtures/missionLedgerFixture';
import type {
  AspirationEditPatch,
  AspirationReviewState,
  BulkAcceptStatus,
  MissionEditPatch,
  MissionReviewState,
  PillarEditPatch,
  PillarReviewState,
  ReviewDecision,
  ReviewFlowState,
  VoiceProfileEditPatch,
  VoiceProfileReviewState,
} from './reviewFlowTypes';

/**
 * Local reducer for the Sprint 1.2 review flow. The reducer is the
 * single owner of decision + edit state; Sprint 1.4 will replace the
 * `BULK_ACCEPT` branch with a real network call (and wire individual
 * decisions into per-row API calls) without changing the action
 * surface the UI components depend on.
 */
type Action =
  | { type: 'SET_MISSION_DECISION'; decision: ReviewDecision }
  | { type: 'SET_PILLAR_DECISION'; pillarId: string; decision: ReviewDecision }
  | { type: 'SET_ASPIRATION_DECISION'; aspirationId: string; decision: ReviewDecision }
  | { type: 'SET_VOICE_DECISION'; decision: ReviewDecision }
  | { type: 'SET_MISSION_EDIT'; patch: MissionEditPatch }
  | { type: 'SET_PILLAR_EDIT'; pillarId: string; patch: PillarEditPatch }
  | { type: 'SET_ASPIRATION_EDIT'; aspirationId: string; patch: AspirationEditPatch }
  | { type: 'SET_VOICE_EDIT'; patch: VoiceProfileEditPatch }
  | { type: 'BULK_ACCEPT_CONFIRM' }
  | { type: 'BULK_ACCEPT_CANCEL' }
  | { type: 'BULK_ACCEPT_COMMIT' };

function initialStateFromSnapshot(snapshot: MissionLedgerSnapshot): ReviewFlowState {
  const mission: MissionReviewState | null = snapshot.mission
    ? { kind: 'mission', rowId: 'mission', decision: 'pending', editPatch: null }
    : null;

  const pillars: Record<string, PillarReviewState> = {};
  for (const pillar of snapshot.pillars) {
    pillars[pillar.id] = {
      kind: 'pillar',
      rowId: pillar.id,
      decision: 'pending',
      editPatch: null,
    };
  }

  const aspirations: Record<string, AspirationReviewState> = {};
  for (const aspiration of snapshot.aspirations) {
    aspirations[aspiration.id] = {
      kind: 'aspiration',
      rowId: aspiration.id,
      decision: 'pending',
      editPatch: null,
    };
  }

  const voiceProfile: VoiceProfileReviewState | null = snapshot.voiceProfile
    ? { kind: 'voiceProfile', rowId: 'voiceProfile', decision: 'pending', editPatch: null }
    : null;

  return {
    mission,
    pillars,
    aspirations,
    voiceProfile,
    bulkAcceptStatus: 'idle',
  };
}

function liftMissingMission(state: ReviewFlowState): MissionReviewState | null {
  return state.mission;
}

function reducer(state: ReviewFlowState, action: Action): ReviewFlowState {
  switch (action.type) {
    case 'SET_MISSION_DECISION': {
      const mission = liftMissingMission(state);
      if (!mission) return state;
      return { ...state, mission: { ...mission, decision: action.decision } };
    }
    case 'SET_PILLAR_DECISION': {
      const existing = state.pillars[action.pillarId];
      if (!existing) return state;
      return {
        ...state,
        pillars: {
          ...state.pillars,
          [action.pillarId]: { ...existing, decision: action.decision },
        },
      };
    }
    case 'SET_ASPIRATION_DECISION': {
      const existing = state.aspirations[action.aspirationId];
      if (!existing) return state;
      return {
        ...state,
        aspirations: {
          ...state.aspirations,
          [action.aspirationId]: { ...existing, decision: action.decision },
        },
      };
    }
    case 'SET_VOICE_DECISION': {
      if (!state.voiceProfile) return state;
      return {
        ...state,
        voiceProfile: { ...state.voiceProfile, decision: action.decision },
      };
    }
    case 'SET_MISSION_EDIT': {
      const mission = liftMissingMission(state);
      if (!mission) return state;
      return {
        ...state,
        mission: { ...mission, decision: 'edited', editPatch: action.patch },
      };
    }
    case 'SET_PILLAR_EDIT': {
      const existing = state.pillars[action.pillarId];
      if (!existing) return state;
      return {
        ...state,
        pillars: {
          ...state.pillars,
          [action.pillarId]: { ...existing, decision: 'edited', editPatch: action.patch },
        },
      };
    }
    case 'SET_ASPIRATION_EDIT': {
      const existing = state.aspirations[action.aspirationId];
      if (!existing) return state;
      return {
        ...state,
        aspirations: {
          ...state.aspirations,
          [action.aspirationId]: { ...existing, decision: 'edited', editPatch: action.patch },
        },
      };
    }
    case 'SET_VOICE_EDIT': {
      if (!state.voiceProfile) return state;
      return {
        ...state,
        voiceProfile: { ...state.voiceProfile, decision: 'edited', editPatch: action.patch },
      };
    }
    case 'BULK_ACCEPT_CONFIRM':
      return { ...state, bulkAcceptStatus: 'confirming' };
    case 'BULK_ACCEPT_CANCEL':
      return { ...state, bulkAcceptStatus: 'idle' };
    case 'BULK_ACCEPT_COMMIT': {
      const promotePending = <T extends { decision: ReviewDecision }>(row: T): T =>
        row.decision === 'pending' ? { ...row, decision: 'kept' } : row;
      return {
        mission: state.mission ? promotePending(state.mission) : null,
        pillars: Object.fromEntries(
          Object.entries(state.pillars).map(([id, row]) => [id, promotePending(row)]),
        ),
        aspirations: Object.fromEntries(
          Object.entries(state.aspirations).map(([id, row]) => [id, promotePending(row)]),
        ),
        voiceProfile: state.voiceProfile ? promotePending(state.voiceProfile) : null,
        bulkAcceptStatus: 'accepted',
      };
    }
    default:
      return state;
  }
}

export interface ReviewFlowController {
  state: ReviewFlowState;
  bulkAcceptStatus: BulkAcceptStatus;
  pendingCount: number;
  setMissionDecision: (decision: ReviewDecision) => void;
  setMissionEdit: (patch: MissionEditPatch) => void;
  setPillarDecision: (pillarId: string, decision: ReviewDecision) => void;
  setPillarEdit: (pillarId: string, patch: PillarEditPatch) => void;
  setAspirationDecision: (aspirationId: string, decision: ReviewDecision) => void;
  setAspirationEdit: (aspirationId: string, patch: AspirationEditPatch) => void;
  setVoiceDecision: (decision: ReviewDecision) => void;
  setVoiceEdit: (patch: VoiceProfileEditPatch) => void;
  requestBulkAccept: () => void;
  cancelBulkAccept: () => void;
  commitBulkAccept: () => void;
}

/**
 * Initialize and own the review-flow state for the lifetime of the
 * component. The hook is intentionally snapshot-driven: callers pass
 * the fresh draft Ledger in and we derive seed state from it. When
 * the snapshot changes between renders we keep the existing state
 * (Sprint 1.2 does not need re-sync semantics; Sprint 1.4 will).
 */
export function useReviewFlowState(snapshot: MissionLedgerSnapshot): ReviewFlowController {
  const initial = useMemo(() => initialStateFromSnapshot(snapshot), [snapshot]);
  const [state, dispatch] = useReducer(reducer, initial);

  const pendingCount = useMemo(() => {
    let count = 0;
    if (state.mission?.decision === 'pending') count += 1;
    if (state.voiceProfile?.decision === 'pending') count += 1;
    for (const row of Object.values(state.pillars)) if (row.decision === 'pending') count += 1;
    for (const row of Object.values(state.aspirations)) if (row.decision === 'pending') count += 1;
    return count;
  }, [state]);

  const setMissionDecision = useCallback(
    (decision: ReviewDecision) => dispatch({ type: 'SET_MISSION_DECISION', decision }),
    [],
  );
  const setMissionEdit = useCallback(
    (patch: MissionEditPatch) => dispatch({ type: 'SET_MISSION_EDIT', patch }),
    [],
  );
  const setPillarDecision = useCallback(
    (pillarId: string, decision: ReviewDecision) =>
      dispatch({ type: 'SET_PILLAR_DECISION', pillarId, decision }),
    [],
  );
  const setPillarEdit = useCallback(
    (pillarId: string, patch: PillarEditPatch) =>
      dispatch({ type: 'SET_PILLAR_EDIT', pillarId, patch }),
    [],
  );
  const setAspirationDecision = useCallback(
    (aspirationId: string, decision: ReviewDecision) =>
      dispatch({ type: 'SET_ASPIRATION_DECISION', aspirationId, decision }),
    [],
  );
  const setAspirationEdit = useCallback(
    (aspirationId: string, patch: AspirationEditPatch) =>
      dispatch({ type: 'SET_ASPIRATION_EDIT', aspirationId, patch }),
    [],
  );
  const setVoiceDecision = useCallback(
    (decision: ReviewDecision) => dispatch({ type: 'SET_VOICE_DECISION', decision }),
    [],
  );
  const setVoiceEdit = useCallback(
    (patch: VoiceProfileEditPatch) => dispatch({ type: 'SET_VOICE_EDIT', patch }),
    [],
  );
  const requestBulkAccept = useCallback(() => dispatch({ type: 'BULK_ACCEPT_CONFIRM' }), []);
  const cancelBulkAccept = useCallback(() => dispatch({ type: 'BULK_ACCEPT_CANCEL' }), []);
  const commitBulkAccept = useCallback(() => dispatch({ type: 'BULK_ACCEPT_COMMIT' }), []);

  return {
    state,
    bulkAcceptStatus: state.bulkAcceptStatus,
    pendingCount,
    setMissionDecision,
    setMissionEdit,
    setPillarDecision,
    setPillarEdit,
    setAspirationDecision,
    setAspirationEdit,
    setVoiceDecision,
    setVoiceEdit,
    requestBulkAccept,
    cancelBulkAccept,
    commitBulkAccept,
  };
}
