import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import {
  TERMS_OF_SERVICE,
  PRIVACY_POLICY,
  PLATFORM_DISCLAIMERS,
  SMS_PROGRAM_TERMS,
} from '@data/legalContent';
import { pageSurface } from '@styles/pageSurface';
import { renderLegalMarkdown, type LegalMarkdownStyles } from '@features/marketing';

type LegalDocType = 'terms' | 'privacy' | 'disclaimer' | 'sms';

interface LegalDoc {
  title: string;
  updated: string;
  content: string;
  path: string;
}

const DOCS: Record<LegalDocType, LegalDoc> = {
  terms: {
    title: 'Terms of Service',
    updated: 'December 3, 2026',
    content: TERMS_OF_SERVICE,
    path: '/terms',
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'November 11, 2026',
    content: PRIVACY_POLICY,
    path: '/privacy-policy',
  },
  disclaimer: {
    title: 'Platform Disclaimers',
    updated: 'November 11, 2026',
    content: PLATFORM_DISCLAIMERS,
    path: '/disclaimer',
  },
  // The text messaging opt-in call to action carriers verify at a public URL.
  sms: {
    title: 'Text Messages',
    updated: 'November 10, 2026',
    content: SMS_PROGRAM_TERMS,
    path: '/sms',
  },
};

const ORDER: LegalDocType[] = ['terms', 'privacy', 'disclaimer', 'sms'];

const INK = '#1F1D12';
const BODY = '#3D3A2E';
const MUTED = '#6B6560';
const RULE = 'rgba(31, 29, 18, 0.10)';
const FONT = "'Manrope', sans-serif";

const LegalPage = ({ type }: { type: LegalDocType }): JSX.Element => {
  const location = useLocation();
  const doc = DOCS[type] ?? DOCS.terms;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [type]);

  const styles: LegalMarkdownStyles = {
    h2: {
      fontSize: '1.25rem',
      fontWeight: 700,
      color: INK,
      fontFamily: FONT,
      letterSpacing: '-0.01em',
      lineHeight: 1.35,
      marginTop: '3.25rem',
      marginBottom: '1rem',
    },
    h3: {
      fontSize: '1rem',
      fontWeight: 700,
      color: INK,
      fontFamily: FONT,
      marginTop: '2rem',
      marginBottom: '0.65rem',
    },
    paragraph: {
      fontSize: '1rem',
      lineHeight: 1.75,
      color: BODY,
      marginBottom: '1.15rem',
      fontFamily: FONT,
    },
    list: { margin: '1rem 0 1.4rem', paddingLeft: '1.25rem' },
    listItem: {
      fontSize: '1rem',
      lineHeight: 1.75,
      color: BODY,
      marginBottom: '0.5rem',
      fontFamily: FONT,
    },
    bold: { color: INK, fontWeight: 700 },
    link: { color: INK, textDecoration: 'underline', textUnderlineOffset: '3px' },
    divider: { border: 'none', borderTop: `1px solid ${RULE}`, margin: '3rem 0' },
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        // Same token the navbar paints, so there is no seam under the header.
        background: pageSurface(location.pathname),
        color: BODY,
        fontFamily: FONT,
        padding: '140px 1.5rem 7rem',
      }}
    >
      <main style={{ maxWidth: '720px', margin: '0 auto' }}>
        <header style={{ marginBottom: '3rem' }}>
          <h1
            style={{
              fontSize: 'clamp(2rem, 5vw, 2.75rem)',
              fontWeight: 800,
              color: INK,
              fontFamily: FONT,
              letterSpacing: '-0.03em',
              lineHeight: 1.1,
              margin: 0,
            }}
          >
            {doc.title}
          </h1>
          <p style={{ fontSize: '0.9rem', color: MUTED, marginTop: '0.85rem' }}>
            Mind Light, PBC. Last updated {doc.updated}.
          </p>
        </header>

        <article>{renderLegalMarkdown(doc.content, styles)}</article>

        <nav
          aria-label="Legal documents"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '1.5rem',
            marginTop: '4rem',
            paddingTop: '2rem',
            borderTop: `1px solid ${RULE}`,
          }}
        >
          {ORDER.filter((key) => key !== type).map((key) => (
            <Link
              key={key}
              to={DOCS[key].path}
              style={{
                color: MUTED,
                fontSize: '0.9rem',
                fontWeight: 600,
                textDecoration: 'underline',
                textUnderlineOffset: '4px',
              }}
            >
              {DOCS[key].title}
            </Link>
          ))}
        </nav>
      </main>
    </div>
  );
};

export default LegalPage;
