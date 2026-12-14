import React from 'react';
import { GRANTS_ACCENT } from '../grantWorkspaceTokens';
import { TRAIL_STAGE_LABELS, type TrailStageIndex } from './trailStage';

export interface TrailDotsProps {
  stage: TrailStageIndex;
}

/**
 * The trail scoreboard: five dots, one per stage (Requirements, Write, Green
 * light, Submit & Export, Hear back). The current stage is enlarged with an
 * accent halo; completed stages are filled; nothing else is decorated. No
 * percentages, no KPI tiles, per the stencil's game-feel rule.
 */
const TrailDots: React.FC<TrailDotsProps> = ({ stage }) => (
  <div
    role="img"
    aria-label={`Trail stage: ${TRAIL_STAGE_LABELS[stage]} (${stage + 1} of ${TRAIL_STAGE_LABELS.length})`}
    style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
  >
    {TRAIL_STAGE_LABELS.map((label, index) => {
      const isCurrent = index === stage;
      const isDone = index < stage;
      const size = isCurrent ? '0.55rem' : '0.4rem';
      return (
        <span
          key={label}
          aria-hidden="true"
          title={label}
          style={{
            width: size,
            height: size,
            borderRadius: '999px',
            background: isDone || isCurrent ? GRANTS_ACCENT : 'rgba(155, 89, 182, 0.2)',
            boxShadow: isCurrent ? '0 0 0 3px rgba(155, 89, 182, 0.22)' : 'none',
            transition: 'background 150ms ease-out, box-shadow 150ms ease-out',
            flexShrink: 0,
          }}
        />
      );
    })}
  </div>
);

export default TrailDots;
