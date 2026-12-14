import React from 'react';

import FadeSection from '@components/ui/FadeSection';
import { light, gold } from '../brandKitTheme';
import TiltCard from '../components/TiltCard';

const TONE_CARDS = [
  {
    title: 'Confident and clear',
    desc: 'We state what we build and label every status honestly: live, building, or roadmap. Claims stay tied to what the product actually does today.',
  },
  {
    title: 'Warm and human',
    desc: 'Professional and approachable at once. We build for institutions, and humans use the tools, so the voice stays empathetic. Helping those that help the world.',
  },
  {
    title: 'Precise and economical',
    desc: 'Every word earns its place. Body text sits near 1rem and headlines run ExtraLight at 200. We respect the reader’s time and intelligence.',
  },
] as const;

const ToneOfVoiceSection = () => (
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
          Tone of voice
        </div>
        <h2
          style={{
            fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
            fontWeight: 200,
            letterSpacing: '-0.02em',
            color: light.ink,
            marginBottom: '2.25rem',
          }}
        >
          How we speak.
        </h2>
      </FadeSection>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {TONE_CARDS.map((item, i) => (
          <FadeSection key={item.title} delay={i * 0.08} style={{ perspective: '900px' }}>
            <TiltCard
              intensity={8}
              style={{
                padding: '2rem',
                background: light.paper,
                border: `1px solid ${light.line}`,
                borderRadius: '16px',
                height: '100%',
                boxShadow: '0 10px 30px rgba(28,28,24,0.04)',
              }}
            >
              <h3
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 700,
                  color: light.ink,
                  marginBottom: '0.6rem',
                }}
              >
                {item.title}
              </h3>
              <p
                style={{
                  fontSize: '0.85rem',
                  color: light.muted,
                  lineHeight: 1.7,
                  fontWeight: 400,
                }}
              >
                {item.desc}
              </p>
            </TiltCard>
          </FadeSection>
        ))}
      </div>
    </div>
  </section>
);

export default ToneOfVoiceSection;
