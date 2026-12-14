import React from 'react';
import { motion } from 'framer-motion';
import { ShieldOff, ArrowLeft, Mail } from 'lucide-react';
import { NAV_ITEMS } from '../DashboardFrame/constants';

/**
 * LockedView — Shown when a team member lacks the required capability
 * for the tab they are trying to access.
 *
 * This gates by role-based capabilities (e.g. a volunteer can't access
 * financials), not by plan tier. It is the permission gate, kept distinct
 * from any future tier/feature gating.
 *
 * @param {string}   tabId        - The nav item id the user tried to access
 * @param {string}   nonprofitId  - The nonprofit id (for contact links)
 * @param {function} onGoBack     - Handler to navigate back to Phil AI
 */
const LockedView = ({ tabId, nonprofitId: _nonprofitId, onGoBack }) => {
  const navItem = NAV_ITEMS.find((item) => item.id === tabId);
  const tabLabel = navItem?.label || 'This Section';

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        padding: '2rem',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        style={{
          maxWidth: '480px',
          width: '100%',
          background: '#fff',
          borderRadius: '28px',
          padding: '2.5rem',
          boxShadow: '0 30px 80px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.04)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.25rem',
          fontFamily: '"Manrope", sans-serif',
          textAlign: 'center',
        }}
      >
        {/* Icon */}
        <div
          style={{
            width: '56px',
            height: '56px',
            background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
            borderRadius: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 8px 20px rgba(239,68,68,0.25)',
          }}
        >
          <ShieldOff size={28} />
        </div>

        {/* Title */}
        <h3
          style={{
            fontSize: '1.3rem',
            fontWeight: '900',
            color: '#1a1a1a',
            margin: 0,
          }}
        >
          Access Restricted
        </h3>

        {/* Description */}
        <p
          style={{
            fontSize: '0.88rem',
            color: '#888',
            lineHeight: '1.65',
            margin: 0,
          }}
        >
          Your current role does not include access to{' '}
          <strong style={{ color: '#555' }}>{tabLabel}</strong>. If you believe this is an error,
          please contact your organization administrator to update your permissions.
        </p>

        {/* Divider */}
        <div
          style={{
            width: '100%',
            height: '1px',
            background: 'rgba(0,0,0,0.06)',
          }}
        />

        {/* Actions */}
        <div
          style={{
            display: 'flex',
            gap: '0.75rem',
            width: '100%',
            flexDirection: 'column',
          }}
        >
          <button
            onClick={onGoBack}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              width: '100%',
              padding: '0.85rem 1.5rem',
              background: '#1a1a1a',
              color: '#fff',
              borderRadius: '14px',
              border: 'none',
              fontWeight: '800',
              fontSize: '0.85rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              fontFamily: '"Manrope", sans-serif',
              letterSpacing: '0.05em',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'scale(1.02)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'scale(1)';
            }}
          >
            <ArrowLeft size={16} /> BACK TO PHIL AI
          </button>

          <button
            onClick={() =>
              window.open('mailto:contact@mindlight.studio?subject=Permission Request', '_blank')
            }
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              width: '100%',
              padding: '0.85rem 1.5rem',
              background: 'transparent',
              color: '#888',
              borderRadius: '14px',
              border: '1px solid rgba(0,0,0,0.08)',
              fontWeight: '700',
              fontSize: '0.8rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              fontFamily: '"Manrope", sans-serif',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'rgba(0,0,0,0.15)';
              e.currentTarget.style.color = '#555';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(0,0,0,0.08)';
              e.currentTarget.style.color = '#888';
            }}
          >
            <Mail size={14} /> Contact Support
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default LockedView;
