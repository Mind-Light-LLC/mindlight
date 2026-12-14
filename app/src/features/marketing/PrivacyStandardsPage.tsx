import React from 'react';
import { motion } from 'framer-motion';
import {
  C,
  FONT_STACK,
  easeOut,
  containerVariants,
} from './privacy-standards/privacyStandardsStyles';
import PrivacyHero from './privacy-standards/PrivacyHero';
import StandardCard from './privacy-standards/StandardCard';
import StandardFigure from './privacy-standards/StandardFigure';
import type { FigureKind } from './privacy-standards/StandardFigure';
import DataUsageRow from './privacy-standards/DataUsageRow';
import LegalDocLink from './privacy-standards/LegalDocLink';

const PrivacyStandardsPage: React.FC = () => {
  const standards: { figure: FigureKind; title: string; summary: string; detail: string }[] = [
    {
      figure: 'profiling',
      // "Consent First" and "No consent, no use" were not true: quality review of
      // Phil's answers is on until an administrator turns it off, and service
      // providers receive data to run the product (Privacy Policy, Section 5).
      title: 'No Ads. No Data Sales.',
      summary: 'No ads, no behavioral profiling, and we do not sell your data.',
      detail:
        'We do not run ads, profile your team, or sell your data. We share it with the service providers that run the product, which our Privacy Policy names, and with services your team chooses to connect.',
    },
    {
      figure: 'ledger',
      title: 'Your records stay with your organization',
      summary:
        'Phil only reads the organization mission and the records your team has confirmed. Private records stay separate.',
      detail:
        'Phil reads the organization mission you keep, and the records your team has confirmed. Internal documents, financial records, and communications stay in their own place and are not added to public profiles.',
    },
    {
      figure: 'training',
      title: 'Your Records Are Not Training Data',
      summary: 'We train no model on your workspace. Your context is read at the moment of a task.',
      detail:
        "Today Phil's chat runs on a model Mind Light adapted from Google's openly published Gemma model and hosts in its own Amazon Web Services account. Phil reads your records when you ask it for something, so what is specific to you comes from your own records at the moment of the task.",
    },
    {
      figure: 'consent',
      title: 'The 100% Consent Rule',
      summary: 'Phil cannot submit, pay, or email anyone without your explicit manual approval.',
      detail:
        'Autonomous actions must remain local. Phil AI cannot finalize grant submissions, process payments, or dispatch external emails without your explicit, manual approval in your dashboard.',
    },
    // Deletion is self-serve (Settings > Account) and drained by the account-erasure-drain
    // cron every 15 minutes. The window stays 30 days until the worker has handled real
    // production requests; do not shorten it here on the strength of the fixture tests.
    {
      figure: 'erase',
      title: 'The Right to Erase',
      summary:
        'Export your record yourself at any time. Request account deletion from Settings, and our team verifies the result.',
      detail:
        'The right to erase is part of ownership. Export is self-serve from your workspace, so your record is yours to take whenever you want it. Choose Delete account in Settings, then Account, to submit an erasure request. You are signed out after the request is accepted; deletion is a separate step, with a 30 day target and verification by our team. Workspace records remain with the organization, including financial records we must retain. Separately from any request, scheduled jobs apply the configured retention windows to assistant conversations and analytics events.',
    },
    {
      figure: 'keys',
      title: 'You Own Your Record',
      summary: 'Your Impact Record belongs to you, not to us. If you leave, it leaves with you.',
      detail:
        'You retain full ownership of your Impact Record. Mind Light is a custodian: we store and protect your records while you use the platform, and they remain yours to take when you go.',
    },
  ];

  const dataUsage = [
    {
      title: 'Authentication Credentials',
      description:
        'Hashed and salted securely on Supabase Auth. We have zero access to your plaintext login keys.',
    },
    {
      title: 'AI Requests',
      description:
        "Today Phil's chat runs on a model Mind Light hosts in its own Amazon Web Services account. Other features send the text a task needs to the outside AI providers our Privacy Policy names. We store what you ask Phil and what it answers.",
    },
    {
      title: 'Secured Financial Handshakes',
      description:
        'Stripe credentials and bank handshakes bypass our servers entirely. Secure payment intents are routed with 100% bank-level end-to-end tokenization.',
    },
  ];

  const legalDocs = [
    { to: '/privacy-policy', label: 'Privacy Policy' },
    { to: '/terms', label: 'Terms of Service' },
    { to: '/disclaimer', label: 'Platform Disclaimers' },
  ];

  return (
    <div
      style={{
        minHeight: '100vh',
        background: C.bg,
        color: C.text,
        fontFamily: FONT_STACK,
        padding: '120px 1.5rem 8rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Background Decorative Blobs */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '-10%',
          right: '-5%',
          width: '50vw',
          height: '50vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(212, 175, 55, 0.08) 0%, transparent 70%)',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: '15%',
          left: '-10%',
          width: '60vw',
          height: '60vw',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(212, 175, 55, 0.05) 0%, transparent 70%)',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          maxWidth: '1100px',
          margin: '0 auto',
          width: '100%',
        }}
      >
        {/* ── HERO SECTION: drawing left, copy right ───────────────── */}
        <PrivacyHero />

        {/* ── CORE STANDARDS GRID ──────────────────────────────────── */}
        <motion.section
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
            gap: '1.5rem',
            marginBottom: '5rem',
          }}
        >
          {standards.map((standard) => (
            <StandardCard
              key={standard.title}
              figure={<StandardFigure kind={standard.figure} />}
              title={standard.title}
              summary={standard.summary}
              detail={standard.detail}
            />
          ))}
        </motion.section>

        {/* ── DATA USAGE OVERVIEW ──────────────────────────────────── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, ease: easeOut }}
          style={{
            background: C.card,
            border: `1px solid ${C.border}`,
            borderRadius: '28px',
            padding: 'clamp(2rem, 5vw, 3.5rem)',
            boxShadow: C.shadow,
            marginBottom: '5rem',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
              gap: '3rem',
              alignItems: 'center',
            }}
          >
            <div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: C.goldDeep,
                  letterSpacing: '0.15em',
                  textTransform: 'uppercase',
                }}
              >
                Detailed Disclosure
              </span>
              <h2
                style={{
                  fontSize: '2.1rem',
                  fontWeight: 900,
                  letterSpacing: '-0.02em',
                  color: C.text,
                  margin: '0.5rem 0 1.25rem',
                  lineHeight: 1.15,
                }}
              >
                What we do with your data.
              </h2>
              <p style={{ fontSize: '0.98rem', lineHeight: 1.6, color: C.muted, margin: 0 }}>
                Where your data is kept, and where it goes when Phil uses an AI model. Our Privacy
                Policy names the companies involved.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {dataUsage.map((row) => (
                <DataUsageRow key={row.title} title={row.title} description={row.description} />
              ))}
            </div>
          </div>
        </motion.section>

        {/* ── LEGAL DOCUMENTS BOTTOM BAR ───────────────────────────── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.3, ease: easeOut }}
          style={{
            borderTop: `1px solid ${C.border}`,
            paddingTop: '3.5rem',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.5rem',
          }}
        >
          <div>
            <h3
              style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 0.5rem', color: C.text }}
            >
              Legal Agreements & Disclaimers
            </h3>
            <p style={{ fontSize: '0.9rem', color: C.muted, margin: 0 }}>
              To view our complete legal terms, privacy policy, and disclaimers, see the pages
              below:
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '1rem',
              flexWrap: 'wrap',
              justifyContent: 'center',
              marginTop: '0.5rem',
            }}
          >
            {legalDocs.map((doc) => (
              <LegalDocLink key={doc.to} to={doc.to} label={doc.label} />
            ))}
          </div>
        </motion.section>
      </div>
    </div>
  );
};

export default PrivacyStandardsPage;
