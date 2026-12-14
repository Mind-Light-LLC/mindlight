import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router';
import Navbar from '@components/ui/layout/Navbar';

import PaymentScene from './payment-handling/PaymentScene';
import PaymentSection from './payment-handling/PaymentSection';
import { sections } from './payment-handling/sections';

// ─── Main Page ───────────────────────────────────────────────────────
const PaymentHandling = () => {
  const [mouse, setMouse] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e) => {
    setMouse({
      x: (e.clientX / window.innerWidth) * 2 - 1,
      y: -(e.clientY / window.innerHeight) * 2 + 1,
    });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      style={{
        minHeight: '100vh',
        background: '#0a0808',
        color: '#fff',
        fontFamily: '"Manrope", sans-serif',
        overflowX: 'hidden',
      }}
    >
      <Navbar />

      {/* ═══════════ HERO ═══════════ */}
      <div
        style={{
          position: 'relative',
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* 3D Scene Background */}
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 0,
            pointerEvents: 'none',
          }}
        >
          <PaymentScene mouse={mouse} />
        </div>

        {/* Gradient overlays */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'radial-gradient(ellipse at center, transparent 20%, #0a0808 80%)',
            zIndex: 1,
            pointerEvents: 'none',
          }}
        />

        {/* Hero Text */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
          style={{
            position: 'relative',
            zIndex: 2,
            textAlign: 'center',
            maxWidth: '800px',
            padding: '0 2rem',
          }}
        >
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              letterSpacing: '0.3em',
              color: '#D4AF37',
              textTransform: 'uppercase',
              marginBottom: '1.5rem',
            }}
          >
            Infrastructure Architecture
          </div>

          <h1
            style={{
              fontSize: 'clamp(2.5rem, 6vw, 5rem)',
              fontWeight: '200',
              letterSpacing: '-0.03em',
              lineHeight: '1.1',
              marginBottom: '1.5rem',
            }}
          >
            Radically fair{' '}
            <span
              style={{
                background: 'linear-gradient(135deg, #D4AF37, #F2D06B)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                fontWeight: '300',
              }}
            >
              capital routing
            </span>
            .
          </h1>

          <p
            style={{
              fontSize: '1.1rem',
              color: 'rgba(255,255,255,0.45)',
              lineHeight: '1.8',
              marginBottom: '2.5rem',
              fontWeight: '400',
            }}
          >
            We don&apos;t punish you for raising money. Every dollar given through Mind Light goes
            directly to the nonprofit, bypassing traditional 3-5% platform extraction fees.
            It&apos;s built for scale, transparency, and impact.
          </p>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <a
              href="#economics"
              className="ml-glass-cta ml-glass-cta--marketing ml-glass-cta--gold-dark"
              style={{
                textDecoration: 'none',
                textTransform: 'uppercase',
                borderStyle: 'solid',
                fontFamily: '"Manrope", sans-serif',
              }}
            >
              SEE THE NUMBERS <span style={{ marginLeft: '0.5rem', fontSize: '1.1rem' }}>↓</span>
            </a>
          </div>
        </motion.div>
      </div>

      {/* ═══════════ CONTENT SECTIONS ═══════════ */}
      <div
        id="economics"
        style={{
          position: 'relative',
          zIndex: 2,
          background: 'linear-gradient(to bottom, transparent, #0a0808 15%, #0a0808)',
        }}
      >
        {sections.map((section, idx) => (
          <PaymentSection key={idx} {...section} index={idx} isLast={idx === sections.length - 1} />
        ))}
      </div>

      {/* ═══════════ CTA ═══════════ */}
      <div
        style={{
          textAlign: 'center',
          padding: '6rem 2rem 8rem',
          position: 'relative',
          zIndex: 2,
          background: '#0a0808',
          borderTop: '1px solid rgba(255,255,255,0.04)',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
        >
          <h2
            style={{
              fontSize: 'clamp(2rem, 4vw, 3.5rem)',
              fontWeight: '200',
              letterSpacing: '-0.02em',
              marginBottom: '1.5rem',
            }}
          >
            Ready to upgrade your infrastructure?
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: 'rgba(255,255,255,0.4)',
              marginBottom: '2.5rem',
              maxWidth: '450px',
              margin: '0 auto 2.5rem',
              lineHeight: '1.7',
            }}
          >
            Sign up for free, connect your organization, and keep 100% of your donations.
          </p>
          <Link
            to="/pricing"
            className="ml-glass-cta ml-glass-cta--marketing ml-glass-cta--gold-dark"
            style={{
              padding: '1.2rem 3rem',
              fontSize: '0.85rem',
              textDecoration: 'none',
              textTransform: 'uppercase',
              borderStyle: 'solid',
              fontFamily: '"Manrope", sans-serif',
            }}
          >
            VIEW PRICING <span style={{ fontSize: '1.2rem' }}>→</span>
          </Link>
        </motion.div>
      </div>
    </div>
  );
};

export default PaymentHandling;
