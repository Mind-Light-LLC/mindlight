import React from 'react';

import { MlGlassPanel } from '@components/ui';

import type { MissionLedgerPillar } from '../fixtures/missionLedgerFixture';
import { ReviewRowControls } from './ReviewRowControls';
import { SourceAttributionBadge } from './SourceAttributionBadge';
import type { PillarEditPatch, PillarReviewState } from './reviewFlowTypes';
import {
  discardedRowStyle,
  inputStyle,
  rowFrameStyle,
  rowHeaderStyle,
  rowMetaStyle,
  sectionBodyStyle,
  sectionEmptyStyle,
  sectionHeadingStyle,
  sectionStyle,
  sectionTitleStyle,
  textareaStyle,
} from './reviewFlowStyles';

export interface PillarsReviewSectionProps {
  pillars: MissionLedgerPillar[];
  states: Record<string, PillarReviewState>;
  onDecision: (pillarId: string, decision: 'kept' | 'edited' | 'discarded') => void;
  onEdit: (pillarId: string, patch: PillarEditPatch) => void;
  disabled?: boolean;
}

function PillarRow({
  pillar,
  state,
  onDecision,
  onEdit,
  disabled,
}: {
  pillar: MissionLedgerPillar;
  state: PillarReviewState;
  onDecision: (decision: 'kept' | 'edited' | 'discarded') => void;
  onEdit: (patch: PillarEditPatch) => void;
  disabled: boolean;
}) {
  const editing = state.decision === 'edited';
  const discarded = state.decision === 'discarded';
  const patch: PillarEditPatch = state.editPatch ?? {
    name: pillar.name,
    summary: pillar.summary,
  };

  return (
    <li
      data-testid={`review-row-pillar-${pillar.id}`}
      style={{
        ...rowFrameStyle,
        ...(discarded ? discardedRowStyle : null),
        listStyle: 'none',
      }}
    >
      <div style={rowHeaderStyle}>
        <div style={rowMetaStyle}>
          <SourceAttributionBadge attribution={pillar.attribution} layout="compact" />
        </div>
        <ReviewRowControls
          decision={state.decision}
          disabled={disabled}
          rowKey={`pillar-${pillar.id}`}
          onKeep={() => onDecision('kept')}
          onEdit={() => onDecision('edited')}
          onDiscard={() => onDecision('discarded')}
        />
      </div>
      {editing ? (
        <>
          <label style={sectionHeadingStyle} htmlFor={`pillar-name-input-${pillar.id}`}>
            Pillar name
          </label>
          <input
            id={`pillar-name-input-${pillar.id}`}
            data-testid={`pillar-name-input-${pillar.id}`}
            type="text"
            value={patch.name}
            disabled={disabled}
            onChange={(e) => onEdit({ ...patch, name: e.target.value })}
            style={inputStyle}
          />
          <label style={sectionHeadingStyle} htmlFor={`pillar-summary-input-${pillar.id}`}>
            One-sentence summary
          </label>
          <textarea
            id={`pillar-summary-input-${pillar.id}`}
            data-testid={`pillar-summary-input-${pillar.id}`}
            value={patch.summary}
            disabled={disabled}
            onChange={(e) => onEdit({ ...patch, summary: e.target.value })}
            style={{ ...textareaStyle, minHeight: '4rem' }}
          />
        </>
      ) : (
        <>
          <h3 style={{ ...sectionTitleStyle, fontSize: '1rem' }}>{pillar.name}</h3>
          <p style={sectionBodyStyle}>{pillar.summary}</p>
        </>
      )}
    </li>
  );
}

export function PillarsReviewSection({
  pillars,
  states,
  onDecision,
  onEdit,
  disabled = false,
}: PillarsReviewSectionProps) {
  const active = pillars
    .filter((p) => p.archivedAt === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  return (
    <MlGlassPanel as="section" data-testid="review-section-pillars" style={sectionStyle}>
      <p style={sectionHeadingStyle}>Pillars</p>
      {active.length === 0 ? (
        <p style={sectionEmptyStyle}>
          Phil drafts three to nine pillars while preparing your mission. None are here yet. You can
          add pillars after you accept the starter mission.
        </p>
      ) : (
        <ul
          style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: 0, margin: 0 }}
        >
          {active.map((pillar) => {
            const state = states[pillar.id];
            if (!state) return null;
            return (
              <PillarRow
                key={pillar.id}
                pillar={pillar}
                state={state}
                disabled={disabled}
                onDecision={(decision) => onDecision(pillar.id, decision)}
                onEdit={(patch) => onEdit(pillar.id, patch)}
              />
            );
          })}
        </ul>
      )}
    </MlGlassPanel>
  );
}
