import React from 'react';
import { motion } from 'framer-motion';
import { Fingerprint } from 'lucide-react';

const SandboxBanner = ({ isSandboxHovered, setIsSandboxHovered, onClaimClick }) => (
  <div
    style={{
      width: '100%',
      background: '#0a0a0a',
      color: '#fff',
      zIndex: 25,
      position: 'relative',
      borderBottom: '1px solid rgba(212, 175, 55, 0.2)',
    }}
  >
    <motion.div
      onMouseEnter={() => setIsSandboxHovered(true)}
      onMouseLeave={() => setIsSandboxHovered(false)}
      animate={{
        height: isSandboxHovered ? 'auto' : '44px',
        backgroundColor: isSandboxHovered ? '#111' : '#0a0a0a',
      }}
      transition={{ type: 'spring', damping: 25, stiffness: 120 }}
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        cursor: 'pointer',
        overflow: 'hidden',
        padding: '0 2rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          maxWidth: '1200px',
          minHeight: '44px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          <Fingerprint size={16} color="#D4AF37" />
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: '900',
              letterSpacing: '0.15em',
              color: '#D4AF37',
            }}
          >
            DEMO MODE : PREVIEW ONLY
          </span>
        </div>

        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              window.open('/pricing', '_blank');
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: '#fff',
              padding: '0.4rem 1rem',
              borderRadius: '8px',
              fontSize: '0.7rem',
              fontWeight: '700',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
            onMouseOut={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
          >
            SEE PRICING
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClaimClick?.();
            }}
            style={{
              background: '#D4AF37',
              border: 'none',
              color: '#000',
              padding: '0.4rem 1rem',
              borderRadius: '8px',
              fontSize: '0.7rem',
              fontWeight: '800',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: '0 4px 12px rgba(212, 175, 55, 0.2)',
            }}
            onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.02)')}
            onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
          >
            CONNECT YOUR ORGANIZATION
          </button>
        </div>
      </div>

      <motion.div
        animate={{ opacity: isSandboxHovered ? 1 : 0, y: isSandboxHovered ? 0 : 5 }}
        style={{
          padding: '1rem 0 2rem',
          textAlign: 'center',
          maxWidth: '600px',
          pointerEvents: isSandboxHovered ? 'auto' : 'none',
        }}
      >
        <div
          style={{
            height: '1px',
            background: 'rgba(212, 175, 55, 0.3)',
            width: '40px',
            margin: '0 auto 1.5rem',
          }}
        />
        <h4 style={{ margin: '0 0 0.5rem', fontSize: '1rem', fontWeight: '800', color: '#fff' }}>
          Ready to start?
        </h4>
        <p style={{ margin: 0, fontSize: '0.9rem', color: '#aaa', lineHeight: '1.6' }}>
          To run your real mission, manage your team, and receive donations, connect your
          organization and leave demo mode.
        </p>
      </motion.div>
    </motion.div>
  </div>
);

export default SandboxBanner;
