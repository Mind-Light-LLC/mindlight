import React, { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { FaShieldAlt, FaChevronDown, FaChevronUp } from 'react-icons/fa';
import {
  COOKIE_CONSENT_KEY as CONSENT_KEY,
  COOKIE_CONSENT_VERSION as CONSENT_VERSION,
  COOKIE_CONSENT_EVENT,
} from '@lib/cookieConsent';
import { CookieConsentPreferences } from '@components/ui/CookieConsentPreferences';

const CookieConsentBanner = () => {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [preferences, setPreferences] = useState({
    essential: true, // Always required
    analytics: true, // PostHog
    functional: true, // Theme, preferences
  });

  useEffect(() => {
    const stored = localStorage.getItem(CONSENT_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        // Re-prompt if consent version is outdated
        if (parsed.version === CONSENT_VERSION) {
          return undefined; // User already consented for this version
        }
      } catch {
        // Invalid stored value, show banner
      }
    }
    // Small delay to avoid jarring load-in with rest of page
    const timer = setTimeout(() => setVisible(true), 2000);
    return () => clearTimeout(timer);
  }, []);

  const handleAcceptAll = () => {
    const consent = {
      version: CONSENT_VERSION,
      essential: true,
      analytics: true,
      functional: true,
      timestamp: new Date().toISOString(),
    };
    localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
    // Broadcast so the PostHog consent bridge opts the visitor in immediately.
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: consent }));
    setVisible(false);
  };

  const handleRejectNonEssential = () => {
    const consent = {
      version: CONSENT_VERSION,
      essential: true,
      analytics: false,
      functional: true,
      timestamp: new Date().toISOString(),
    };
    localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
    // Dispatch event so PostHog can be conditionally disabled
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: consent }));
    setVisible(false);
  };

  const handleSavePreferences = () => {
    const consent = {
      version: CONSENT_VERSION,
      ...preferences,
      essential: true, // Cannot be disabled
      timestamp: new Date().toISOString(),
    };
    localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: consent }));
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          id="cookie-consent-banner"
          data-ph-safe=""
          data-ml-surface="cookie_banner"
          initial={{ y: 120, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 120, opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          style={{
            position: 'fixed',
            bottom: '1.5rem',
            left: '50%',
            x: '-50%',
            width: '95%',
            maxWidth: '680px',
            zIndex: 200000,
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          <div
            style={{
              background:
                'linear-gradient(155deg, rgba(252, 249, 242, 0.88) 0%, rgba(244, 238, 225, 0.92) 100%)',
              backdropFilter: 'blur(22px) saturate(1.15)',
              WebkitBackdropFilter: 'blur(22px) saturate(1.15)',
              border: '1px solid rgba(28, 26, 23, 0.08)',
              borderRadius: '20px',
              padding: '1.5rem 2rem',
              boxSizing: 'border-box',
              maxHeight: 'calc(100dvh - 3rem)',
              overflowY: 'auto',
              boxShadow:
                '0 20px 56px rgba(28, 26, 23, 0.18), 0 0 0 1px rgba(212, 175, 55, 0.14), inset 0 1px 0 rgba(255,255,255,0.6)',
            }}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '1rem',
                marginBottom: '1rem',
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'rgba(212, 175, 55, 0.1)',
                  border: '1px solid rgba(212, 175, 55, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <FaShieldAlt size={16} color="#D4AF37" />
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: '700',
                    color: '#1c1a17',
                    marginBottom: '0.4rem',
                    letterSpacing: '0.02em',
                  }}
                >
                  Privacy & Cookie Preferences
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.78rem',
                    lineHeight: '1.6',
                    color: '#6b6560',
                  }}
                >
                  We use essential cookies for authentication and optional analytics to improve your
                  experience. Read our{' '}
                  <Link
                    to="/privacy-policy"
                    style={{ color: '#D4AF37', textDecoration: 'none', fontWeight: '600' }}
                  >
                    Privacy Policy
                  </Link>{' '}
                  for full details.
                </p>
              </div>
            </div>

            <CookieConsentPreferences
              expanded={expanded}
              preferences={preferences}
              onToggle={(category) =>
                setPreferences((current) => ({ ...current, [category]: !current[category] }))
              }
            />

            {/* Actions */}
            <div
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}
            >
              <button
                id="cookie-accept-all"
                type="button"
                data-ml-action="cookie.accept_all"
                onClick={handleAcceptAll}
                className="btn-reset ml-cookie-glass-btn ml-cookie-glass-btn--primary"
              >
                Accept All
              </button>

              <button
                id="cookie-reject-non-essential"
                type="button"
                data-ml-action={expanded ? 'cookie.save_preferences' : 'cookie.essential_only'}
                onClick={expanded ? handleSavePreferences : handleRejectNonEssential}
                className="btn-reset ml-cookie-glass-btn ml-cookie-glass-btn--secondary"
              >
                {expanded ? 'Save Preferences' : 'Essential Only'}
              </button>

              <button
                id="cookie-customize"
                aria-expanded={expanded}
                aria-controls="cookie-consent-preferences"
                type="button"
                data-ml-action="cookie.customize"
                onClick={() => setExpanded(!expanded)}
                className="btn-reset ml-cookie-glass-btn ml-cookie-glass-btn--ghost"
                style={{ marginLeft: 'auto' }}
              >
                {expanded ? (
                  <>
                    Less <FaChevronUp size={10} />
                  </>
                ) : (
                  <>
                    Customize <FaChevronDown size={10} />
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CookieConsentBanner;

// Canonical consent reader now lives in `@lib/cookieConsent`. Re-exported here
// for backward compatibility with any `from '.../CookieConsentBanner'` imports.
export { getCookieConsent } from '@lib/cookieConsent';
