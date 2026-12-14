import React from 'react';
import { Link } from 'react-router';

import FadeSection from '@components/ui/FadeSection';
import { sec, secFont } from '../securityTheme';
import { useDevice } from '@contexts/DeviceContext';

const SecurityFooterCta = () => {
  const { isMobile } = useDevice();
  return (
    <section
      style={{
        textAlign: 'center',
        padding: '4rem 1.5rem 7rem',
        borderTop: `1px solid ${sec.lineSoft}`,
      }}
    >
      <FadeSection>
        <h2
          style={{
            fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
            fontWeight: 200,
            letterSpacing: '-0.02em',
            color: sec.ink,
            marginBottom: '0.9rem',
          }}
        >
          See something? Tell us.
        </h2>
        <p
          style={{
            fontSize: '1rem',
            color: sec.muted,
            lineHeight: 1.7,
            maxWidth: '520px',
            margin: '0 auto 2.25rem',
          }}
        >
          We would rather hear about a weakness than have it sit quietly. Report anything you find,
          and read how we handle data across the platform.
        </p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <a
            href="mailto:contact@mindlight.studio?subject=Security%20report"
            className="ml-glass-cta ml-glass-cta--marketing ml-glass-cta--gold-light"
            style={{
              textDecoration: 'none',
              textTransform: 'uppercase',
              borderStyle: 'solid',
              fontFamily: sec.font,
            }}
          >
            Report a vulnerability
          </a>
          <Link
            to="/privacy"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.85rem 1.6rem',
              fontSize: secFont(0.78, isMobile),
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: sec.inkSoft,
              textDecoration: 'none',
              background: sec.panel,
              border: `1px solid ${sec.line}`,
              borderRadius: '999px',
              fontFamily: sec.font,
            }}
          >
            Privacy standards
          </Link>
        </div>
      </FadeSection>
    </section>
  );
};

export default SecurityFooterCta;
