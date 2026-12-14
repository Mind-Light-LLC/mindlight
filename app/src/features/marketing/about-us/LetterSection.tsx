import React from 'react';
import { motion } from 'framer-motion';

import { aboutTheme, aboutEase } from './aboutTheme';

// The founder letter, paragraph by paragraph. House style: plain conversational
// voice, no em dashes, honest framing (we are building, not claims of proven
// traction). Self-aware on purpose: it names what it is and argues from the
// product's actual structure instead of sentiment.
const LETTER: string[] = [
  'I want to be honest about what this page is. It is a founder letter on a startup website, and every founder letter says the company cares. So instead of telling you we care, I will walk you through the reasoning, because the reasoning is the product.',
  'I got here through film. Mind Light started as a studio telling nonprofit stories, and if you spend enough time inside these organizations you watch the same day play out everywhere. The people closest to the work spend their hours proving things. Proving to a funder that the program is real. Proving to a donor that the money landed. Proving to a board that the numbers hold. The proof lives scattered across spreadsheets, portals, and inboxes, and the work waits while they go gather it.',
  'There is a harder problem underneath that one. Trust in giving has been spent by people who treated generosity as an opportunity, and every misused dollar makes the next honest organization work harder to be believed. The groups doing everything right pay the price for the ones who did not.',
  'So the idea behind Mind Light fits in one sentence: put the work and the proof in the same place. One workspace holds your programs, finances, donors, and grants. Phil, the AI teammate inside it, works only from your real records, so when he drafts a grant application every claim traces back to something true. And when a donor looks at your public profile, what they see is verified, not decorated.',
  'A few decisions were structural from day one and will not move. We take nothing from donations. Our revenue comes from software, so we only win if the tool is genuinely worth paying for. Trust signals cannot be bought here, and no tier, payment, or partnership will ever move one. Your data stays yours, with a plain answer to who can see it and when it leaves.',
  'We are early. There is no long customer list to point at yet, and I will not pretend there is one. What exists is the platform, working, and a clear idea of who it is for: the small teams closest to the work, who deserve infrastructure as good as anything the largest companies run on.',
  'Below this letter is a short history of how giving became organized, era by era. We read it as instructions. Every age widened who could give and sharpened how organizations turned generosity into change. We are trying to carry that line forward.',
];

// ── A letter from our founder ────────────────────────────────────────
export const LetterSection = () => (
  <section
    style={{
      padding: '5rem 1.5rem 6rem',
      borderTop: `1px solid ${aboutTheme.lineSoft}`,
    }}
  >
    <motion.article
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.8, ease: aboutEase }}
      style={{
        maxWidth: '760px',
        margin: '0 auto',
        background: aboutTheme.paper,
        border: `1px solid ${aboutTheme.line}`,
        borderRadius: '20px',
        padding: 'clamp(2rem, 5vw, 4rem)',
        boxShadow: '0 24px 70px rgba(28, 28, 24, 0.07)',
      }}
    >
      <div
        style={{
          fontSize: '0.65rem',
          fontWeight: 800,
          letterSpacing: '0.28em',
          color: aboutTheme.goldLabel,
          textTransform: 'uppercase',
          marginBottom: '1.5rem',
        }}
      >
        A letter from our founder
      </div>

      <h2
        style={{
          fontSize: 'clamp(1.7rem, 3.4vw, 2.4rem)',
          fontWeight: 200,
          letterSpacing: '-0.02em',
          lineHeight: 1.2,
          color: aboutTheme.ink,
          marginBottom: '2rem',
        }}
      >
        Why we build Mind Light.
      </h2>

      {LETTER.map((para, i) => (
        <p
          key={i}
          style={{
            fontSize: '1.06rem',
            lineHeight: 1.85,
            color: aboutTheme.inkSoft,
            fontWeight: 400,
            margin: '0 0 1.4rem',
          }}
        >
          {para}
        </p>
      ))}

      {/* Signature */}
      <div style={{ marginTop: '2.5rem' }}>
        <div
          style={{
            fontSize: '0.9rem',
            color: aboutTheme.muted,
            marginBottom: '0.6rem',
          }}
        >
          With respect,
        </div>
        <div
          style={{
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: '1.9rem',
            fontStyle: 'italic',
            color: aboutTheme.ink,
            lineHeight: 1,
            marginBottom: '0.6rem',
          }}
        >
          Dishant Pujara
        </div>
        <div
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: aboutTheme.goldLabel,
          }}
        >
          Founder and CEO, Mind Light
        </div>
      </div>
    </motion.article>
  </section>
);
