import React from 'react';
import { motion } from 'framer-motion';
import { FaLaptop, FaYoutube } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';
import logo from '@assets/images/mindlight_hero_logo.png';
import {
  isMobileExemptStakeholderKind,
  useStakeholderPrincipal,
} from '@contexts/StakeholderPrincipalContext';

/**
 * The gate the operator workspace shows on the mobile device profile.
 * A phone or tablet in portrait selects that profile. A narrow desktop window does not.
 * Donor, board, and beneficiary stakeholder hats are exempt so mobile participants can act.
 */
const MobileRestriction = () => {
  const { t } = useTranslation('common');
  const { principalKind } = useStakeholderPrincipal();
  if (isMobileExemptStakeholderKind(principalKind)) {
    return null;
  }
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{
        position: 'fixed',
        inset: 0,
        background: '#050505',
        zIndex: 999999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem',
        textAlign: 'center',
        color: '#F5EFE0',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      {/* Background Atmosphere */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '120%',
          height: '120%',
          background:
            'radial-gradient(circle at center, rgba(212, 175, 55, 0.08) 0%, transparent 70%)',
          zIndex: -1,
          pointerEvents: 'none',
        }}
      />

      <motion.img
        src={logo}
        alt="Mind Light"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2 }}
        style={{ height: '40px', marginBottom: '3rem' }}
      />

      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.3 }}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.5rem',
          maxWidth: '320px',
        }}
      >
        <div
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: 'rgba(212, 175, 55, 0.1)',
            border: '1px solid rgba(212, 175, 55, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#D4AF37',
            marginBottom: '1rem',
          }}
        >
          <FaLaptop size={24} />
        </div>

        <h1
          style={{
            fontFamily: '"Fraunces", Georgia, serif',
            fontSize: '1.45rem',
            fontWeight: '600',
            lineHeight: 1.2,
            letterSpacing: '-0.01em',
            margin: 0,
          }}
        >
          {t('desktop.requiredTitle')}
        </h1>

        <p
          style={{
            fontSize: '0.92rem',
            lineHeight: '1.65',
            color: 'rgba(245, 239, 224, 0.72)',
            margin: 0,
          }}
        >
          {t('desktop.requiredBody')}
        </p>

        <div
          style={{
            height: '1px',
            width: '40px',
            background: 'rgba(212, 175, 55, 0.3)',
            margin: '1rem 0',
          }}
        />

        <p
          style={{
            fontSize: '0.88rem',
            fontWeight: '700',
            color: '#D4AF37',
            margin: 0,
          }}
        >
          {t('desktop.visitOnLaptop')}
        </p>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            width: '100%',
            marginTop: '2rem',
          }}
        >
          <a
            href="https://www.youtube.com/@mindlightfilms"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              textDecoration: 'none',
              color: '#000',
              background: '#F5EFE0',
              padding: '1rem',
              borderRadius: '12px',
              fontSize: '0.9rem',
              fontWeight: '800',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.8rem',
            }}
          >
            <FaYoutube size={16} /> {t('desktop.viewNarrativeWork')}
          </a>

          <button
            onClick={() => (window.location.href = 'mailto:contact@mindlight.studio')}
            style={{
              background: 'transparent',
              color: 'rgba(245, 239, 224, 0.8)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              padding: '1rem',
              borderRadius: '12px',
              fontSize: '0.9rem',
              fontWeight: '700',
              fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            {t('desktop.contactStrategicSupport')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default MobileRestriction;
