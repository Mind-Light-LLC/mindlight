import React from 'react';
import { motion } from 'framer-motion';
import { FaGlobe } from 'react-icons/fa';

const NonprofitSkeleton = () => (
  <div
    style={{
      minHeight: '100vh',
      width: '100vw',
      background: '#0a0808',
      color: '#F5EFE0',
      fontFamily: '"Manrope", sans-serif',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '2rem',
    }}
  >
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1.5rem',
        maxWidth: '400px',
        textAlign: 'center',
      }}
    >
      <motion.div
        animate={{ opacity: [0.3, 0.7, 0.3] }}
        transition={{ duration: 1.5, repeat: Infinity }}
        style={{
          width: '80px',
          height: '80px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #D4AF37 0%, #8B7355 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <FaGlobe size={32} style={{ opacity: 0.5 }} />
      </motion.div>

      <div style={{ color: '#D4AF37', fontSize: '0.8rem', letterSpacing: '3px' }}>
        LOADING NONPROFIT
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
        <motion.div
          animate={{ opacity: [0.2, 0.4, 0.2] }}
          transition={{ duration: 1.2, repeat: Infinity }}
          style={{
            height: '24px',
            background: '#333',
            borderRadius: '4px',
            width: '80%',
            margin: '0 auto',
          }}
        />
        <motion.div
          animate={{ opacity: [0.2, 0.4, 0.2] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: 0.2 }}
          style={{
            height: '16px',
            background: '#222',
            borderRadius: '4px',
            width: '60%',
            margin: '0 auto',
          }}
        />
        <motion.div
          animate={{ opacity: [0.2, 0.4, 0.2] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: 0.4 }}
          style={{ height: '100px', background: '#1a1a1a', borderRadius: '8px', width: '100%' }}
        />
      </div>
    </motion.div>
  </div>
);

export default NonprofitSkeleton;
