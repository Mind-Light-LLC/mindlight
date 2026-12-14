import React from 'react';

import { MlGlassPanel } from '@components/ui';

import type { MissionLedgerMission } from '../fixtures/missionLedgerFixture';
import { ReviewDecisionBadge, ReviewRowControls } from './ReviewRowControls';
import { SourceAttributionBadge } from './SourceAttributionBadge';
import type { MissionEditPatch, MissionReviewState } from './reviewFlowTypes';
import {
  discardedRowStyle,
  inputStyle,
  rowFrameStyle,
  rowHeaderStyle,
  rowMetaStyle,
  sectionBodyStyle,
  sectionEmptyStyle,
  sectionHeaderRowStyle,
  sectionHeadingStyle,
  sectionStyle,
  sectionTitleStyle,
  textareaStyle,
} from './reviewFlowStyles';

export interface MissionReviewSectionProps {
  mission: MissionLedgerMission | null;
  state: MissionReviewState | null;
  onDecision: (decision: 'kept' | 'edited' | 'discarded') => void;
  onEdit: (patch: MissionEditPatch) => void;
  disabled?: boolean;
}

export function MissionReviewSection({
  mission,
  state,
  onDecision,
  onEdit,
  disabled = false,
}: MissionReviewSectionProps) {
  if (!mission || !state) {
    return (
      <MlGlassPanel as="section" data-testid="review-section-mission" style={sectionStyle}>
        <p style={sectionHeadingStyle}>Mission</p>
        <p style={sectionEmptyStyle}>
          Phil has not drafted a mission statement yet. Once that draft is ready you can accept,
          edit, or discard it here.
        </p>
      </MlGlassPanel>
    );
  }

  const editing = state.decision === 'edited';
  const discarded = state.decision === 'discarded';
  const patch: MissionEditPatch = state.editPatch ?? {
    statement: mission.statement,
    narrative: mission.narrative,
  };

  return (
    <MlGlassPanel as="section" data-testid="review-section-mission" style={sectionStyle}>
      <div style={sectionHeaderRowStyle}>
        <p style={sectionHeadingStyle}>Mission</p>
        <ReviewDecisionBadge decision={state.decision} />
      </div>
      <div
        style={{ ...rowFrameStyle, ...(discarded ? discardedRowStyle : null) }}
        data-testid="review-row-mission"
      >
        <div style={rowHeaderStyle}>
          <div style={rowMetaStyle}>
            <SourceAttributionBadge attribution={mission.attribution} layout="expanded" />
          </div>
          <ReviewRowControls
            decision={state.decision}
            disabled={disabled}
            rowKey="mission"
            onKeep={() => onDecision('kept')}
            onEdit={() => onDecision('edited')}
            onDiscard={() => onDecision('discarded')}
          />
        </div>
        {editing ? (
          <>
            <label style={sectionHeadingStyle} htmlFor="mission-statement-input">
              Mission statement
            </label>
            <input
              id="mission-statement-input"
              data-testid="mission-statement-input"
              type="text"
              value={patch.statement ?? ''}
              disabled={disabled}
              onChange={(e) => onEdit({ ...patch, statement: e.target.value })}
              style={inputStyle}
            />
            <label style={sectionHeadingStyle} htmlFor="mission-narrative-input">
              Narrative
            </label>
            <textarea
              id="mission-narrative-input"
              data-testid="mission-narrative-input"
              value={patch.narrative ?? ''}
              disabled={disabled}
              onChange={(e) => onEdit({ ...patch, narrative: e.target.value })}
              style={textareaStyle}
            />
          </>
        ) : (
          <>
            <h2 style={sectionTitleStyle}>{mission.statement ?? 'Untitled mission'}</h2>
            {mission.narrative ? <p style={sectionBodyStyle}>{mission.narrative}</p> : null}
          </>
        )}
      </div>
    </MlGlassPanel>
  );
}
