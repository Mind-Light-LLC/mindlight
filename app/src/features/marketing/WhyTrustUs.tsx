import React from 'react';
import { motion } from 'framer-motion';

import { sec } from './security/securityTheme';
import StandardCard from './privacy-standards/StandardCard';
import { FIGURE_CSS } from './privacy-standards/StandardFigure';
import TrustHero from './why-trust-us/TrustHero';
import TrustCompare from './why-trust-us/TrustCompare';
import TrustReceipts from './why-trust-us/TrustReceipts';
import { SilosFigure, ContextFigure, HarnessFigure } from './why-trust-us/TrustFigures';

/**
 * Why Trust Us — light vellum page in the same visual language as /security
 * and /privacy. Makes the case against the status quo: data silos, AI bolted
 * on without context, and trust signals that can be bought. Three pillars
 * (expandable, with animated figures), an elsewhere-vs-here comparison, and
 * links to the pages that carry the proof.
 */

const PILLARS = [
  {
    figure: <SilosFigure />,
    title: 'One workspace, not ten silos',
    summary:
      'Most tools scatter your donors, finances, programs, and grants across systems that do not talk. We keep them in one place, so the proof is always where the work is.',
    detail:
      'Elsewhere, your story lives in a donor database, a spreadsheet, a grant portal, and an inbox, and every report means reassembling it by hand. Here, the ledger, programs, donors, and grants share one workspace. Context stops leaking between tools, and the answer to any question is already attached to the record it came from.',
  },
  {
    figure: <ContextFigure />,
    title: 'Context beats training',
    summary:
      'Modern AI models are already capable. What they lack is your context. We supply it at the moment of the task, so your data does not need to train anything.',
    detail:
      'Phil works by reading your workspace when you ask for something, through a governed world model. Capability ships with the model; judgment about your organization comes from your records at read time. We do not train any model on your workspace.',
  },
  {
    figure: <HarnessFigure />,
    title: 'Harnesses, not a chat box',
    summary:
      'We designed the harnesses and actions for real nonprofit work, so getting things done is simple: ask, review, approve.',
    detail:
      'Phil is wired to real actions: drafting a grant from your outcomes, reconciling the ledger, onboarding volunteers, thanking donors. Every action stops for your approval before anything leaves the workspace. The result is work you can hand off without handing over control.',
  },
];

const WhyTrustUs = (): JSX.Element => (
  <main
    style={{
      minHeight: '100vh',
      background: sec.bg,
      color: sec.ink,
      fontFamily: sec.font,
      overflowX: 'hidden',
    }}
  >
    <style>{FIGURE_CSS}</style>

    <TrustHero />

    {/* the three pillars of the case */}
    <section style={{ padding: '1rem 1.5rem 4rem' }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '1.25rem',
          }}
        >
          {PILLARS.map((pillar) => (
            <StandardCard
              key={pillar.title}
              figure={pillar.figure}
              title={pillar.title}
              summary={pillar.summary}
              detail={pillar.detail}
            />
          ))}
        </motion.div>
      </div>
    </section>

    <TrustCompare />
    <TrustReceipts />
  </main>
);

export default WhyTrustUs;
