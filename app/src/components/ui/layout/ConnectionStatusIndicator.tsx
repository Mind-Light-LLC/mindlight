/**
 * CONNECTION STATUS INDICATOR
 *
 * A subtle UI component that shows connection status without being intrusive.
 * Only appears when there's an issue, and provides smart retry functionality.
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaWifi, FaExclamationTriangle, FaSync, FaCheckCircle } from 'react-icons/fa';
import {
  useConnectionStatus,
  resetCircuitBreaker,
  checkConnectionHealth,
  getCacheAge,
} from '@lib/connectionResilience';
import { useRefreshNonprofits } from '@hooks/useNonprofits';

// Format cache age for display
const formatCacheAge = (ageMs) => {
  if (!ageMs) return null;
  const minutes = Math.floor(ageMs / 60000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

/**
 * Connection Status Banner
 * Shows at the top of the screen when there are connection issues
 */
const ConnectionStatusBanner = ({ style = {} }) => {
  const {
    status: _status,
    isOnline,
    isDegraded: _isDegraded,
    isOffline,
    isRecovering,
  } = useConnectionStatus();
  const refreshNonprofits = useRefreshNonprofits();
  const [isRetrying, setIsRetrying] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const cacheAge = getCacheAge();
  const cacheAgeFormatted = formatCacheAge(cacheAge);

  // Don&apos;t show if everything is fine
  if (isOnline && !showSuccess) return null;

  const handleRetry = async () => {
    setIsRetrying(true);
    resetCircuitBreaker();

    const healthy = await checkConnectionHealth();
    if (healthy) {
      refreshNonprofits();
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    }

    setIsRetrying(false);
  };

  // Success state
  if (showSuccess) {
    return (
      <motion.div
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -50, opacity: 0 }}
        style={{
          position: 'fixed',
          top: '1rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          background: 'rgba(39, 174, 96, 0.95)',
          color: '#fff',
          padding: '0.75rem 1.5rem',
          borderRadius: '50px',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: '0.85rem',
          fontWeight: '500',
          boxShadow: '0 4px 20px rgba(39, 174, 96, 0.3)',
          ...style,
        }}
      >
        <FaCheckCircle />
        Connection restored
      </motion.div>
    );
  }

  // Degraded/Offline state
  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -50, opacity: 0 }}
        style={{
          position: 'fixed',
          top: '1rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          background: isOffline ? 'rgba(231, 76, 60, 0.95)' : 'rgba(241, 196, 15, 0.95)',
          color: isOffline ? '#fff' : '#333',
          padding: '0.75rem 1.5rem',
          borderRadius: '50px',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: '0.85rem',
          fontWeight: '500',
          boxShadow: isOffline
            ? '0 4px 20px rgba(231, 76, 60, 0.3)'
            : '0 4px 20px rgba(241, 196, 15, 0.3)',
          ...style,
        }}
      >
        {isOffline ? <FaExclamationTriangle /> : <FaWifi />}

        <span>
          {isOffline ? 'Connection lost' : isRecovering ? 'Reconnecting...' : 'Connection unstable'}
        </span>

        {cacheAgeFormatted && (
          <span
            style={{
              opacity: 0.7,
              fontSize: '0.75rem',
              padding: '2px 8px',
              background: 'rgba(0,0,0,0.1)',
              borderRadius: '10px',
            }}
          >
            Data from {cacheAgeFormatted}
          </span>
        )}

        <button
          onClick={handleRetry}
          disabled={isRetrying}
          style={{
            background: 'rgba(255,255,255,0.2)',
            border: 'none',
            color: 'inherit',
            padding: '0.4rem 0.8rem',
            borderRadius: '20px',
            cursor: isRetrying ? 'wait' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            fontSize: '0.8rem',
            fontWeight: '600',
            transition: 'all 0.2s',
          }}
        >
          <FaSync
            style={{
              animation: isRetrying ? 'spin 1s linear infinite' : 'none',
            }}
          />
          {isRetrying ? 'Retrying...' : 'Retry'}
        </button>
      </motion.div>
    </AnimatePresence>
  );
};

/**
 * CSS for spin animation (add to global styles if not present)
 */
const spinKeyframes = `
@keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}
`;

// Inject keyframes if not present
if (typeof document !== 'undefined') {
  const styleId = 'connection-status-styles';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = spinKeyframes;
    document.head.appendChild(style);
  }
}

export default ConnectionStatusBanner;
