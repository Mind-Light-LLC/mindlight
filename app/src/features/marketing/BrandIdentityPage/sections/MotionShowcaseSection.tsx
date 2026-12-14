import React, { useState } from 'react';

import FadeSection from '@components/ui/FadeSection';
import { light, gold, fonts } from '../brandKitTheme';
import EasingCurve from './motion/EasingCurve';
import MotionTile from './motion/MotionTile';
import { MOTION_DEFS } from './motion/motionData';

const MotionShowcaseSection = () => {
  const [replayToken, setReplayToken] = useState(0);

  return (
    <section style={{ padding: '4rem 1.5rem', borderTop: `1px solid ${light.lineSoft}` }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <FadeSection>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: 800,
              letterSpacing: '0.26em',
              color: gold.label,
              textTransform: 'uppercase',
              marginBottom: '1.25rem',
            }}
          >
            Motion
          </div>
          <h2
            style={{
              fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
              fontWeight: 200,
              letterSpacing: '-0.02em',
              lineHeight: 1.15,
              color: light.ink,
              marginBottom: '0.9rem',
            }}
          >
            How the product moves.
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: light.muted,
              lineHeight: 1.7,
              maxWidth: '580px',
              marginBottom: '2.5rem',
            }}
          >
            Motion is part of the brand. One easing curve and a small vocabulary of moves give the
            whole platform a single, calm sense of rhythm. Replay any of them.
          </p>
        </FadeSection>

        <FadeSection delay={0.05}>
          <EasingCurve />
        </FadeSection>

        {/* Vocabulary header + replay all */}
        <FadeSection delay={0.1}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
              margin: '2.25rem 0 1.25rem',
            }}
          >
            <div
              style={{
                fontSize: '0.65rem',
                fontWeight: 700,
                letterSpacing: '0.2em',
                color: light.faint,
                textTransform: 'uppercase',
              }}
            >
              Motion vocabulary
            </div>
            <button
              type="button"
              onClick={() => setReplayToken((n) => n + 1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.55rem 1.1rem',
                fontSize: '0.7rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#fff',
                background: gold.gradient,
                border: 'none',
                borderRadius: '999px',
                cursor: 'pointer',
                fontFamily: fonts.sans,
                boxShadow: '0 6px 18px rgba(184,134,11,0.3)',
              }}
            >
              Replay all
            </button>
          </div>
        </FadeSection>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: '1.25rem',
          }}
        >
          {MOTION_DEFS.map((def) => (
            <MotionTile key={def.id} def={def} replayToken={replayToken} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default MotionShowcaseSection;
