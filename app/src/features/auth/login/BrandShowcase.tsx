import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BrandShowcaseCanvas } from './BrandShowcaseCanvas';

export const givingStatements = [
  'Charitable giving is the lifeblood of civic progress, funding the critical margins of social change.',
  'The nonprofit sector represents the conscience of society, stepping in where markets and governments cannot.',
  'Philanthropy is more than charity; it is an investment in our collective humanity and shared future.',
  'Every act of giving is a vote for the kind of world we want to build together.',
  'Nonprofits transform private generosity into public progress, one community at a time.',
  'Giving is not just about making a donation; it is about making a difference.',
  'The best way to predict the future is to create it, through the organizations that serve the common good.',
  'Charitable giving empowers individuals to become active participants in solving global challenges.',
  'A healthy nonprofit sector is essential for a vibrant, resilient, and equitable democracy.',
  'Generosity is the thread that binds communities, fostering trust and mutual support.',
  'Through philanthropy, we translate empathy into action and hope into reality.',
  'Nonprofits are the laboratory of social innovation, pioneering solutions for a better tomorrow.',
  'Giving is an act of hope, an affirmation that we can leave the world better than we found it.',
  'Charity provides temporary relief, but philanthropy seeks to solve the root causes of systemic issues.',
  'The nonprofit sector provides critical voices for the underrepresented and vulnerable.',
  'True wealth is not measured by what we accumulate, but by what we share with others.',
  'Generosity is a powerful force for unity, bringing people together across diverse backgrounds.',
  'Nonprofits cultivate the arts, protect our environment, and preserve our shared heritage.',
  'The act of giving strengthens the giver, building a deeper connection to the human family.',
  'In times of crisis, the nonprofit sector is the first to respond and the last to leave.',
] as const;

const BrandShowcase = () => {
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.floor(Math.random() * givingStatements.length),
  );

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((prev) => {
        const available = givingStatements.map((_, idx) => idx).filter((idx) => idx !== prev);
        return available[Math.floor(Math.random() * available.length)];
      });
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div
      style={{
        flex: '1.4',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#050505',
        padding: 'var(--ml-fit-hero-padding)',
        boxSizing: 'border-box',
        overflow: 'hidden',
        borderRight: '1px solid rgba(212, 175, 55, 0.08)',
      }}
    >
      <BrandShowcaseCanvas />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 30% 40%, rgba(212, 175, 55, 0.08) 0%, transparent 60%)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.6) 100%)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      <div
        data-testid="login-brand-showcase-column"
        style={{
          position: 'relative',
          zIndex: 2,
          maxWidth: '600px',
          width: '100%',
          alignSelf: 'stretch',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxSizing: 'border-box',
          paddingTop: 'clamp(1.5rem, 6vh, 4.25rem)',
          paddingBottom: 'clamp(0.25rem, 1.5vh, 1rem)',
          gap: 'clamp(2.5rem, 8vh, 6rem)',
        }}
      >
        <div>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            style={{
              color: '#ffffff',
              fontSize: 'clamp(2rem, 4.5vw, 2.75rem)',
              fontWeight: 900,
              lineHeight: '1.2',
              letterSpacing: '-0.04em',
              margin: '0 0 1rem',
              fontFamily: '"Outfit", "Inter", sans-serif',
            }}
          >
            The Engine of
            <br />
            <span style={{ color: '#D4AF37' }}>Social Progress</span>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            style={{
              color: 'rgba(255, 255, 255, 0.65)',
              fontSize: '1.05rem',
              lineHeight: '1.6',
              margin: 0,
              fontWeight: 500,
              maxWidth: '520px',
            }}
          >
            Nonprofits are the vital catalyst for a more just, creative, and compassionate world. At
            Mind Light, we build the technology to help them focus on what matters most.
          </motion.p>
        </div>

        <motion.div
          data-testid="login-brand-quote-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          style={{
            position: 'relative',
            width: '100%',
            maxWidth: '520px',
            minHeight: '150px',
            marginTop: 'auto',
            boxSizing: 'border-box',
            borderRadius: '16px',
            padding: '1.5rem',
            background: 'rgba(212, 175, 55, 0.03)',
            border: '1px solid rgba(212, 175, 55, 0.15)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: '0.5rem',
              left: '1rem',
              fontSize: '4rem',
              color: 'rgba(212, 175, 55, 0.08)',
              fontFamily: 'Georgia, serif',
              lineHeight: 1,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            “
          </div>

          <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
            <AnimatePresence mode="wait">
              <motion.p
                key={currentIndex}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.4 }}
                style={{
                  color: 'rgba(255, 255, 255, 0.9)',
                  fontSize: '1.1rem',
                  lineHeight: '1.62',
                  fontStyle: 'italic',
                  fontWeight: 500,
                  margin: 0,
                  paddingLeft: '1rem',
                  paddingRight: '1rem',
                }}
              >
                {givingStatements[currentIndex]}
              </motion.p>
            </AnimatePresence>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '1.25rem',
              paddingLeft: '1rem',
              paddingRight: '1rem',
            }}
          >
            <span
              style={{
                fontSize: '0.75rem',
                color: 'rgba(212, 175, 55, 0.6)',
                fontWeight: 600,
                letterSpacing: '0.05em',
              }}
            >
              {String(currentIndex + 1).padStart(2, '0')} /{' '}
              {String(givingStatements.length).padStart(2, '0')}
            </span>

            <div
              style={{
                width: '60px',
                height: '2px',
                background: 'rgba(255, 255, 255, 0.1)',
                borderRadius: '1px',
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              <motion.div
                key={currentIndex}
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 6, ease: 'linear' }}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  height: '100%',
                  background: '#D4AF37',
                }}
              />
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default BrandShowcase;
