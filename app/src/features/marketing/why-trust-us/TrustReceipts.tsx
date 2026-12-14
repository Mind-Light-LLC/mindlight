import React from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router';
import { ShieldCheck, EyeOff, BookOpen } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { sec } from '../security/securityTheme';

/**
 * TrustReceipts — the closing section: an honest statement of where we are,
 * and links to the pages that carry the proof (security practices, privacy
 * standards, the founder letter).
 */

interface Receipt {
  icon: LucideIcon;
  title: string;
  desc: string;
  to: string;
}

const RECEIPTS: Receipt[] = [
  {
    icon: ShieldCheck,
    title: 'Security practices',
    desc: 'Who can see your data, and the controls we hold ourselves to.',
    to: '/security',
  },
  {
    icon: EyeOff,
    title: 'Privacy standards',
    desc: 'What we share and with whom, how export and erasure work, and your ownership.',
    to: '/privacy',
  },
  {
    icon: BookOpen,
    title: 'Why we build this',
    desc: 'The founder letter, and the reasoning behind the structure.',
    to: '/about',
  },
];

const TrustReceipts = (): JSX.Element => (
  <section style={{ padding: '4rem 1.5rem 6rem', borderTop: `1px solid ${sec.lineSoft}` }}>
    <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
      <h2
        style={{
          fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
          fontWeight: 200,
          letterSpacing: '-0.02em',
          color: sec.ink,
          marginBottom: '0.9rem',
        }}
      >
        The receipts.
      </h2>
      <p
        style={{
          fontSize: '1rem',
          color: sec.muted,
          lineHeight: 1.7,
          maxWidth: '620px',
          marginBottom: '2.5rem',
        }}
      >
        We are early, and we will not claim a track record we have not earned yet. What we can show
        you today is the design: how access works, how consent works, and why the incentives point
        the same direction you do.
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {RECEIPTS.map((r, i) => (
          <motion.div
            key={r.to}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: i * 0.06 }}
          >
            <Link
              to={r.to}
              style={{
                display: 'block',
                height: '100%',
                boxSizing: 'border-box',
                padding: '1.6rem',
                background: sec.paper,
                border: `1px solid ${sec.line}`,
                borderRadius: '16px',
                textDecoration: 'none',
                transition: 'border-color 0.25s ease, transform 0.25s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = sec.goldEdge;
                e.currentTarget.style.transform = 'translateY(-4px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = sec.line;
                e.currentTarget.style.transform = 'none';
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '40px',
                  height: '40px',
                  borderRadius: '11px',
                  background: sec.goldSoft,
                  border: `1px solid ${sec.goldEdge}`,
                  marginBottom: '1rem',
                }}
              >
                <r.icon size={20} color={sec.gold} strokeWidth={1.6} />
              </span>
              <h3
                style={{ fontSize: '1rem', fontWeight: 700, color: sec.ink, margin: '0 0 0.5rem' }}
              >
                {r.title}
              </h3>
              <p style={{ fontSize: '0.82rem', color: sec.muted, lineHeight: 1.6, margin: 0 }}>
                {r.desc}
              </p>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  </section>
);

export default TrustReceipts;
