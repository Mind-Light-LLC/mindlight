import React from 'react';
import { motion } from 'framer-motion';
import { FaCheckCircle, FaBolt } from 'react-icons/fa';
import Modal from '@components/ui/Modal';

interface DonationSuccessViewProps {
  onClose: () => void;
  successAmount: number;
  finalName: string;
}

const DonationSuccessView = ({ onClose, successAmount, finalName }: DonationSuccessViewProps) => {
  return (
    <Modal isOpen onClose={onClose} variant="giving" size="sm" aria-label="Donation confirmed">
      <Modal.Body padding="lg">
        <div style={{ textAlign: 'center', padding: '1.5rem 0.5rem' }}>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', damping: 10 }}
            style={{
              width: '80px',
              height: '80px',
              borderRadius: '50%',
              background: 'rgba(39, 174, 96, 0.12)',
              border: '2px solid rgba(39, 174, 96, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.5rem',
            }}
          >
            <FaCheckCircle size={36} color="#27AE60" />
          </motion.div>
          <h2
            style={{
              fontFamily: 'Manrope, sans-serif',
              color: '#27AE60',
              fontSize: '1.2rem',
              margin: '0 0 0.5rem',
              letterSpacing: '1px',
            }}
          >
            DONATION CONFIRMED
          </h2>
          <p style={{ color: '#888', fontSize: '0.85rem', margin: '0 0 1rem' }}>
            Your ${successAmount.toFixed(2)} donation to{' '}
            <strong style={{ color: '#D4AF37' }}>{finalName}</strong> has been processed instantly.
          </p>
          <div
            style={{
              padding: '0.6rem 1rem',
              borderRadius: '8px',
              background: 'rgba(39,174,96,0.06)',
              border: '1px solid rgba(39,174,96,0.15)',
              color: '#27AE60',
              fontSize: '0.7rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              marginBottom: '1.5rem',
            }}
          >
            <FaBolt size={10} /> One-Click • No redirect • Instant
          </div>
          <button
            onClick={onClose}
            style={{
              width: '100%',
              padding: '0.8rem',
              borderRadius: '10px',
              background: '#D4AF37',
              color: '#0a0808',
              border: 'none',
              fontWeight: '800',
              fontSize: '0.85rem',
              cursor: 'pointer',
              fontFamily: '"Manrope", sans-serif',
            }}
          >
            Done
          </button>
        </div>
      </Modal.Body>
    </Modal>
  );
};

export default DonationSuccessView;
