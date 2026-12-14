import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X, ShieldCheck } from 'lucide-react';
import { useStripeCheckout } from '@hooks/useStripeCheckout';

const UpgradeToVerifiedBanner = ({ nonprofitId }) => {
  const [isDismissed, setIsDismissed] = useState(false);
  const { redirectToCheckout, isRedirecting } = useStripeCheckout(nonprofitId);

  if (isDismissed) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: -20, x: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: -20, x: 20 }}
        style={{
          position: 'fixed',
          top: '2rem',
          right: '2rem',
          zIndex: 10005, // Above standard modals (10000)
          background: 'linear-gradient(135deg, #1a1a1a 0%, #2a2a2a 100%)',
          border: '1px solid rgba(212, 175, 55, 0.3)',
          borderRadius: '16px',
          padding: '1.25rem',
          width: '320px',
          boxShadow: '0 15px 40px rgba(0, 0, 0, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          pointerEvents: 'auto',
        }}
      >
        <button
          onClick={() => setIsDismissed(true)}
          style={{
            position: 'absolute',
            top: '0.75rem',
            right: '0.75rem',
            background: 'rgba(255,255,255,0.1)',
            border: 'none',
            borderRadius: '50%',
            width: '24px',
            height: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#aaa',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = '#fff';
            e.currentTarget.style.background = 'rgba(255,255,255,0.2)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = '#aaa';
            e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
          }}
        >
          <X size={14} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ShieldCheck size={20} color="#D4AF37" />
          <h4
            style={{
              margin: 0,
              color: '#fff',
              fontSize: '0.95rem',
              fontWeight: '800',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Become Verified
          </h4>
        </div>

        <p style={{ margin: 0, color: '#aaa', fontSize: '0.8rem', lineHeight: '1.5' }}>
          Unlock maximum grant credibility and unthrottled access to actionable insights.
        </p>

        <button
          onClick={() => redirectToCheckout('verified')}
          disabled={isRedirecting}
          style={{
            padding: '0.75rem 1rem',
            background: 'linear-gradient(135deg, #D4AF37 0%, #B8860B 100%)',
            border: 'none',
            borderRadius: '10px',
            color: '#000',
            fontWeight: '800',
            fontSize: '0.8rem',
            cursor: isRedirecting ? 'wait' : 'pointer',
            transition: 'all 0.2s',
            textTransform: 'uppercase',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '0.5rem',
            marginTop: '0.25rem',
          }}
        >
          {isRedirecting ? (
            'Redirecting...'
          ) : (
            <>
              <Sparkles size={16} />
              Upgrade Now
            </>
          )}
        </button>
      </motion.div>
    </AnimatePresence>
  );
};

export default UpgradeToVerifiedBanner;
