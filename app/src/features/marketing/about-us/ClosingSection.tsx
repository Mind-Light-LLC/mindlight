import React from 'react';
import { Link } from 'react-router';

import DemoButton from '@components/ui/DemoButton';
import { aboutTheme } from './aboutTheme';
import { FadeSection } from './FadeSection';

// ── Closing: place Mind Light in the line of history, invite a look ──
export const ClosingSection = () => (
  <section
    style={{
      textAlign: 'center',
      padding: '6rem 1.5rem 8rem',
      borderTop: `1px solid ${aboutTheme.lineSoft}`,
    }}
  >
    <FadeSection>
      <div
        style={{
          fontSize: '0.65rem',
          fontWeight: 800,
          letterSpacing: '0.28em',
          color: aboutTheme.goldLabel,
          textTransform: 'uppercase',
          marginBottom: '1.25rem',
        }}
      >
        The next era
      </div>
      <h2
        style={{
          fontSize: 'clamp(2rem, 4vw, 3rem)',
          fontWeight: 200,
          letterSpacing: '-0.02em',
          lineHeight: 1.15,
          color: aboutTheme.ink,
          marginBottom: '1.5rem',
        }}
      >
        Built for the organizations
        <br />
        that carry the work forward.
      </h2>
      <p
        style={{
          fontSize: '1.05rem',
          color: aboutTheme.muted,
          lineHeight: 1.8,
          maxWidth: '540px',
          margin: '0 auto 2.5rem',
          fontWeight: 400,
        }}
      >
        Explore the nonprofits already on the map, and see what modern infrastructure for
        philanthropy looks like when it is built around trust.
      </p>
      <div
        style={{
          display: 'flex',
          gap: '1rem',
          justifyContent: 'center',
          flexWrap: 'wrap',
        }}
      >
        <Link
          to="/discovery-map"
          className="ml-glass-cta ml-glass-cta--marketing ml-glass-cta--gold-light"
          style={{
            textDecoration: 'none',
            textTransform: 'uppercase',
            borderStyle: 'solid',
            fontFamily: aboutTheme.font,
          }}
        >
          Explore the map <span style={{ fontSize: '1.1rem' }}>→</span>
        </Link>
        <DemoButton tone="charcoal">Request a demo</DemoButton>
      </div>
    </FadeSection>
  </section>
);
