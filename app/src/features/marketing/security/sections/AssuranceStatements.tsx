import React from 'react';

import { sec, secFont } from '../securityTheme';
import { SECURITY_CLAIMS } from '../securityClaims';
import { useDevice } from '@contexts/DeviceContext';

type AssuranceStatementsProps = {
  claims?: typeof SECURITY_CLAIMS;
};

const AssuranceStatements = ({ claims = SECURITY_CLAIMS }: AssuranceStatementsProps) => {
  const { isMobile } = useDevice();
  return (
    <section
      aria-labelledby="security-assurance-heading"
      style={{ padding: '4rem 1.5rem', borderTop: `1px solid ${sec.lineSoft}` }}
    >
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <div
          style={{
            fontSize: secFont(0.65, isMobile),
            fontWeight: 800,
            letterSpacing: '0.26em',
            color: sec.goldLabel,
            textTransform: 'uppercase',
            marginBottom: '1.25rem',
          }}
        >
          Verified facts
        </div>
        <h2
          id="security-assurance-heading"
          style={{
            fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
            fontWeight: 200,
            letterSpacing: '-0.02em',
            color: sec.ink,
            marginBottom: '0.9rem',
          }}
        >
          What we can state, and what we cannot.
        </h2>
        <p
          style={{
            fontSize: '1rem',
            color: sec.muted,
            lineHeight: 1.7,
            maxWidth: '640px',
            marginBottom: '2.25rem',
          }}
        >
          Seven statements. Each one is checked against the product, not against a roadmap.
        </p>
        <ol
          style={{
            margin: 0,
            padding: 0,
            listStyle: 'none',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          {claims.map((claim, index) => (
            <li
              key={claim.id}
              style={{
                background: sec.paper,
                border: `1px solid ${sec.line}`,
                borderRadius: '16px',
                padding: '1.5rem 1.6rem',
              }}
            >
              <p
                style={{
                  fontSize: secFont(0.62, isMobile),
                  fontWeight: 800,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: sec.goldLabel,
                  margin: '0 0 0.45rem',
                }}
              >
                {String(index + 1).padStart(2, '0')}
              </p>
              <h3
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 700,
                  color: sec.ink,
                  margin: '0 0 0.55rem',
                }}
              >
                {claim.title}
              </h3>
              <p style={{ fontSize: '0.95rem', color: sec.inkSoft, lineHeight: 1.7, margin: 0 }}>
                {claim.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export default AssuranceStatements;
