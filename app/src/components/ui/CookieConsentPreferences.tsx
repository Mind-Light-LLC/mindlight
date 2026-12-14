import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { CookieConsent } from '@lib/cookieConsent';

type PreferenceKey = 'analytics' | 'functional';

export function CookieConsentPreferences({
  expanded,
  preferences,
  onToggle,
}: {
  expanded: boolean;
  preferences: Pick<CookieConsent, PreferenceKey>;
  onToggle: (key: PreferenceKey) => void;
}): JSX.Element {
  return (
    <AnimatePresence>
      {expanded && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.25 }}
          id="cookie-consent-preferences"
          style={{ overflow: 'hidden', marginBottom: '1rem' }}
        >
          <div
            style={{
              background: 'rgba(28, 26, 23, 0.04)',
              borderRadius: '12px',
              padding: '1rem 1.2rem',
              border: '1px solid rgba(28, 26, 23, 0.06)',
            }}
          >
            {/* Essential */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.8rem',
              }}
            >
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: '700', color: '#1c1a17' }}>
                  Essential
                </div>
                <div style={{ fontSize: '0.65rem', color: '#8a8378' }}>
                  Authentication, security, session management
                </div>
              </div>
              <div
                style={{
                  fontSize: '0.6rem',
                  color: '#1e7a4b',
                  fontWeight: '700',
                  background: 'rgba(39, 174, 96, 0.12)',
                  padding: '0.25rem 0.6rem',
                  borderRadius: '6px',
                  border: '1px solid rgba(39, 174, 96, 0.2)',
                }}
              >
                ALWAYS ON
              </div>
            </div>

            {/* Analytics */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.8rem',
              }}
            >
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: '700', color: '#1c1a17' }}>
                  Analytics
                </div>
                <div style={{ fontSize: '0.65rem', color: '#8a8378' }}>
                  Cross-visit cookies and session insights. Anonymous, cookieless usage is always
                  measured to keep the site working.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Analytics"
                aria-checked={preferences.analytics}
                onClick={() => onToggle('analytics')}
                style={{
                  width: '40px',
                  height: '22px',
                  borderRadius: '11px',
                  background: preferences.analytics ? '#D4AF37' : '#cfc8ba',
                  border: 'none',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'background 0.3s ease',
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    background: '#fff',
                    position: 'absolute',
                    top: '3px',
                    left: preferences.analytics ? '21px' : '3px',
                    transition: 'left 0.3s ease',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                  }}
                />
              </button>
            </div>

            {/* Functional */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: '700', color: '#1c1a17' }}>
                  Functional
                </div>
                <div style={{ fontSize: '0.65rem', color: '#8a8378' }}>
                  Theme preferences, display settings
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Functional"
                aria-checked={preferences.functional}
                onClick={() => onToggle('functional')}
                style={{
                  width: '40px',
                  height: '22px',
                  borderRadius: '11px',
                  background: preferences.functional ? '#D4AF37' : '#cfc8ba',
                  border: 'none',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'background 0.3s ease',
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    background: '#fff',
                    position: 'absolute',
                    top: '3px',
                    left: preferences.functional ? '21px' : '3px',
                    transition: 'left 0.3s ease',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                  }}
                />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
