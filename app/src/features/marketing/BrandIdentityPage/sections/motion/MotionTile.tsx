import React, { useState } from 'react';
import { useReducedMotion } from 'framer-motion';

import { light, gold, fonts } from '../../brandKitTheme';
import type { MotionDef } from './motionData';

export interface MotionTileProps {
  def: MotionDef;
  /** Bumping this from the parent replays every tile at once. */
  replayToken: number;
}

const MotionTile = ({ def, replayToken }: MotionTileProps) => {
  const [local, setLocal] = useState(0);
  const reduce = useReducedMotion() ?? false;
  const key = `${replayToken}-${local}`;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: light.paper,
        border: `1px solid ${light.line}`,
        borderRadius: '16px',
        overflow: 'hidden',
      }}
    >
      {/* Stage */}
      <div
        style={{
          height: '120px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem',
          background: 'radial-gradient(circle at 50% 0%, rgba(184,134,11,0.06), transparent 70%)',
        }}
      >
        {def.render(key, reduce)}
      </div>

      {/* Meta */}
      <div
        style={{
          padding: '1rem 1.1rem 1.1rem',
          borderTop: `1px solid ${light.lineSoft}`,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '0.92rem', fontWeight: 700, color: light.ink }}>
            {def.label}
          </span>
          <button
            type="button"
            onClick={() => setLocal((n) => n + 1)}
            aria-label={`Replay ${def.label}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.3rem 0.65rem',
              fontSize: '0.62rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: gold.label,
              background: gold.soft,
              border: `1px solid ${gold.edge}`,
              borderRadius: '999px',
              cursor: 'pointer',
              fontFamily: fonts.sans,
            }}
          >
            Replay
          </button>
        </div>
        <p style={{ fontSize: '0.76rem', color: light.muted, lineHeight: 1.55, margin: 0 }}>
          {def.blurb}
        </p>
        <code style={{ fontSize: '0.66rem', color: gold.label, fontFamily: fonts.mono }}>
          {def.code}
        </code>
      </div>
    </div>
  );
};

export default MotionTile;
