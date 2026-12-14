import React from 'react';

import FadeSection from '@components/ui/FadeSection';
import { light, fonts } from '../brandKitTheme';

const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

const BrandIdentityFooterCta = () => (
  <section
    style={{
      textAlign: 'center',
      padding: '4rem 1.5rem 5rem',
      borderTop: `1px solid ${light.lineSoft}`,
    }}
  >
    <FadeSection>
      <h2
        style={{
          fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
          fontWeight: 200,
          letterSpacing: '-0.02em',
          color: light.ink,
          marginBottom: '0.9rem',
        }}
      >
        One system, end to end.
      </h2>
      <p
        style={{
          fontSize: '1rem',
          color: light.muted,
          lineHeight: 1.7,
          maxWidth: '480px',
          margin: '0 auto 2.25rem',
        }}
      >
        The mark, the motion, the color, the type, and the voice, all drawn from a single source of
        truth.
      </p>
      <button
        type="button"
        onClick={scrollToTop}
        className="ml-glass-cta ml-glass-cta--marketing ml-glass-cta--gold-light"
        style={{
          textTransform: 'uppercase',
          borderStyle: 'solid',
          cursor: 'pointer',
          fontFamily: fonts.sans,
        }}
      >
        Back to top <span style={{ fontSize: '1.1rem' }}>↑</span>
      </button>
    </FadeSection>
  </section>
);

export default BrandIdentityFooterCta;
