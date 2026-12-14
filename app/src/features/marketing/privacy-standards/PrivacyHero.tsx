import React from 'react';
import { motion } from 'framer-motion';
import { Shield } from 'lucide-react';
import { C, easeOut } from './privacyStandardsStyles';
import CareIllustration from './CareIllustration';
import { FIGURE_CSS } from './StandardFigure';
import { mediaBelow } from '@styles/breakpoints';

/**
 * PrivacyHero — drawing left, copy right. The gold-gradient headline matches
 * the /agent-workforce hero treatment. Also injects the shared standard-figure
 * hover CSS so the cards below animate.
 */

const GOLD_GRADIENT =
  'linear-gradient(180deg, #F4DD7E 0%, #E5C24E 26%, #D4AF37 50%, #B58B1A 74%, #8F6B0F 88%, #C9A02C 100%)';

const goldTextStyle = {
  backgroundImage: GOLD_GRADIENT,
  backgroundClip: 'text',
  WebkitBackgroundClip: 'text',
  color: 'transparent',
  WebkitTextFillColor: 'transparent',
} as const;

const PrivacyHero = (): JSX.Element => (
  <>
    <style>
      {`
        .pv-hero {
          display: grid;
          grid-template-columns: minmax(300px, 460px) 1fr;
          gap: clamp(2rem, 5vw, 4rem);
          align-items: center;
          text-align: left;
          margin-bottom: 4.5rem;
        }
        @media ${mediaBelow('lg')} {
          .pv-hero {
            grid-template-columns: 1fr;
            text-align: center;
          }
          .pv-hero-art {
            order: 2;
            max-width: 420px;
            margin: 0 auto;
          }
          .pv-hero-copy {
            align-items: center;
          }
        }
        ${FIGURE_CSS}
      `}
    </style>
    <motion.header
      className="pv-hero"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: easeOut }}
    >
      <CareIllustration />

      <div
        className="pv-hero-copy"
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.4rem 0.8rem',
            background: 'rgba(212, 175, 55, 0.1)',
            border: `1px solid rgba(212, 175, 55, 0.25)`,
            borderRadius: '999px',
            color: C.goldDeep,
            fontSize: '0.72rem',
            fontWeight: 800,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            marginBottom: '1.5rem',
          }}
        >
          <Shield size={12} strokeWidth={2.5} />
          Trust & Sovereignty
        </div>

        <h1
          style={{
            fontSize: 'clamp(2.4rem, 4.6vw, 4rem)',
            fontWeight: 900,
            lineHeight: 1.05,
            letterSpacing: '-0.04em',
            color: C.text,
            margin: 0,
          }}
        >
          Your data is <span style={goldTextStyle}>sovereign</span>.<br />
          We <span style={goldTextStyle}>guard</span> your workspace.
        </h1>

        <p
          style={{
            fontSize: 'clamp(1rem, 1.3vw, 1.2rem)',
            lineHeight: 1.6,
            color: C.muted,
            maxWidth: '620px',
            marginTop: '1.5rem',
            marginRight: 0,
            marginBottom: 0,
            marginLeft: 0,
          }}
        >
          We hold ourselves to transparent privacy standards, ensuring your organization&apos;s
          records and assets belong exclusively to you.
        </p>
      </div>
    </motion.header>
  </>
);

export default PrivacyHero;
