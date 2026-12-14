import React from 'react';

import { MlGlassPanel } from '@components/ui';

import type { MissionLedgerAspiration } from '../fixtures/missionLedgerFixture';
import { ReviewRowControls } from './ReviewRowControls';
import { SourceAttributionBadge } from './SourceAttributionBadge';
import type { AspirationEditPatch, AspirationReviewState } from './reviewFlowTypes';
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
  textareaStyle,
} from './reviewFlowStyles';

export interface AspirationsReviewSectionProps {
  aspirations: MissionLedgerAspiration[];
  states: Record<string, AspirationReviewState>;
  onDecision: (aspirationId: string, decision: 'kept' | 'edited' | 'discarded') => void;
  onEdit: (aspirationId: string, patch: AspirationEditPatch) => void;
  disabled?: boolean;
}

function AspirationRow({
  aspiration,
  state,
  onDecision,
  onEdit,
  disabled,
}: {
  aspiration: MissionLedgerAspiration;
  state: AspirationReviewState;
  onDecision: (decision: 'kept' | 'edited' | 'discarded') => void;
  onEdit: (patch: AspirationEditPatch) => void;
  disabled: boolean;
}) {
  const editing = state.decision === 'edited';
  const discarded = state.decision === 'discarded';
  const patch: AspirationEditPatch = state.editPatch ?? {
    headline: aspiration.headline,
    horizon: aspiration.horizon,
  };

  return (
    <li
      data-testid={`review-row-aspiration-${aspiration.id}`}
      style={{
        ...rowFrameStyle,
        ...(discarded ? discardedRowStyle : null),
        listStyle: 'none',
      }}
    >
      <div style={rowHeaderStyle}>
        <div style={rowMetaStyle}>
          <SourceAttributionBadge attribution={aspiration.attribution} layout="compact" />
        </div>
        <ReviewRowControls
          decision={state.decision}
          disabled={disabled}
          rowKey={`aspiration-${aspiration.id}`}
          onKeep={() => onDecision('kept')}
          onEdit={() => onDecision('edited')}
          onDiscard={() => onDecision('discarded')}
        />
      </div>
      {editing ? (
        <>
          <label style={sectionHeadingStyle} htmlFor={`aspiration-headline-input-${aspiration.id}`}>
            North-star headline
          </label>
          <textarea
            id={`aspiration-headline-input-${aspiration.id}`}
            data-testid={`aspiration-headline-input-${aspiration.id}`}
            value={patch.headline}
            disabled={disabled}
            onChange={(e) => onEdit({ ...patch, headline: e.target.value })}
            style={{ ...textareaStyle, minHeight: '4rem' }}
          />
          <label style={sectionHeadingStyle} htmlFor={`aspiration-horizon-input-${aspiration.id}`}>
            Horizon (optional)
          </label>
          <input
            id={`aspiration-horizon-input-${aspiration.id}`}
            data-testid={`aspiration-horizon-input-${aspiration.id}`}
            type="text"
            value={patch.horizon ?? ''}
            disabled={disabled}
            onChange={(e) =>
              onEdit({ ...patch, horizon: e.target.value === '' ? null : e.target.value })
            }
            style={inputStyle}
          />
        </>
      ) : (
        <p style={sectionBodyStyle}>
          {aspiration.headline}
          {aspiration.horizon ? (
            <span style={{ opacity: 0.7 }}> ({aspiration.horizon})</span>
          ) : null}
        </p>
      )}
    </li>
  );
}

export function AspirationsReviewSection({
  aspirations,
  states,
  onDecision,
  onEdit,
  disabled = false,
}: AspirationsReviewSectionProps) {
  const visible = aspirations.filter((a) => a.status !== 'retired');

  return (
    <MlGlassPanel as="section" data-testid="review-section-aspirations" style={sectionStyle}>
      <p style={sectionHeadingStyle}>Aspirations</p>
      {visible.length === 0 ? (
        <p style={sectionEmptyStyle}>
          No aspirations were drafted yet. North-star goals are optional and can be added after you
          accept the starter mission.
        </p>
      ) : (
        <ul
          style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: 0, margin: 0 }}
        >
          {visible.map((aspiration) => {
            const state = states[aspiration.id];
            if (!state) return null;
            return (
              <AspirationRow
                key={aspiration.id}
                aspiration={aspiration}
                state={state}
                disabled={disabled}
                onDecision={(decision) => onDecision(aspiration.id, decision)}
                onEdit={(patch) => onEdit(aspiration.id, patch)}
              />
            );
          })}
        </ul>
      )}
    </MlGlassPanel>
  );
}
