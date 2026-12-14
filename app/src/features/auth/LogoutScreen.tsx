import React from 'react';
import { Link, useSearchParams } from 'react-router';
import { motion } from 'framer-motion';
import { Home } from 'lucide-react';
import { useAuth } from '@contexts/AuthContext';

const legalLinkStyle = {
  color: 'rgba(255,255,255,0.6)',
  textDecoration: 'none',
  fontSize: '0.65rem',
  letterSpacing: '0.06em',
  textTransform: 'uppercase' as const,
  fontWeight: 700,
};

const pageBackground =
  'radial-gradient(ellipse at top, rgba(212,175,55,0.35) 0%, rgba(212,175,55,0.1) 30%, transparent 65%), linear-gradient(180deg, #040404 0%, #0a0a0a 45%, #111111 100%)';

const LogoutScreen = () => {
  const [searchParams] = useSearchParams();
  const isTimeout = searchParams.get('reason') === 'timeout';
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = React.useState(true);
  const hasSignedOutRef = React.useRef(false);
  const signInPath = '/login';

  // Actually clear the session here (the nav / dashboard only redirect us in),
  // so the pending state below covers the async sign-out and we land on the
  // logged-out screen directly, never flashing the logged-out home.
  React.useEffect(() => {
    if (hasSignedOutRef.current) return undefined;
    hasSignedOutRef.current = true;
    let active = true;
    void (async () => {
      try {
        await signOut();
      } finally {
        if (active) setSigningOut(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [signOut]);

  if (signingOut) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: pageBackground,
          color: '#F6F1E7',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1.5rem',
          fontFamily: '"Manrope", sans-serif',
        }}
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 0.9, ease: 'linear', repeat: Infinity }}
          style={{
            height: '44px',
            width: '44px',
            borderRadius: '50%',
            border: '3px solid rgba(212,175,55,0.25)',
            borderTopColor: '#D4AF37',
          }}
        />
        <span
          style={{
            color: 'rgba(255,255,255,0.72)',
            fontSize: '0.95rem',
            letterSpacing: '0.02em',
          }}
        >
          Signing you out…
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: pageBackground,
        color: '#F6F1E7',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
        position: 'relative',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, transparent 35%), linear-gradient(315deg, rgba(212,175,55,0.06) 0%, transparent 35%)',
          pointerEvents: 'none',
        }}
      />

      {/* Top spacing placeholder */}
      <div style={{ position: 'relative', zIndex: 1, padding: '1.5rem 1.5rem 0' }}></div>

      <main
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth: '720px',
          margin: '0 auto',
          padding: '2rem 1.5rem 4rem',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          style={{
            background:
              'linear-gradient(180deg, rgba(20, 20, 20, 0.6) 0%, rgba(10, 10, 10, 0.85) 100%)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderTop: '1px solid rgba(255,255,255,0.15)',
            borderRadius: '32px',
            boxShadow: '0 32px 100px rgba(0,0,0,0.6), inset 0 1px 1px rgba(255,255,255,0.08)',
            backdropFilter: 'blur(32px)',
            padding: '3.5rem 2.5rem',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <motion.img
            src="/favicon-white.png"
            alt="Mind Light"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1, duration: 0.45 }}
            style={{
              height: '84px',
              width: '84px',
              objectFit: 'contain',
              marginBottom: '2rem',
              display: 'block',
            }}
            onError={(e) => {
              e.currentTarget.src = '/favicon.ico';
              e.currentTarget.style.filter =
                'invert(1) brightness(1.45) sepia(1) hue-rotate(10deg) saturate(5)';
            }}
          />

          <h1
            style={{
              margin: '0 0 1.25rem',
              fontSize: 'clamp(2rem, 5vw, 3.3rem)',
              lineHeight: 1.02,
              fontWeight: 900,
              letterSpacing: '-0.04em',
              color: '#FFFFFF',
            }}
          >
            {isTimeout ? 'You were logged out due to inactivity.' : 'You are logged out.'}
          </h1>

          {isTimeout && (
            <p
              style={{
                maxWidth: '520px',
                margin: '0 auto 1.8rem',
                fontSize: '0.98rem',
                lineHeight: 1.65,
                color: 'rgba(255,255,255,0.72)',
              }}
            >
              We protected the workspace after 10 minutes without activity. Sign back in to resume
              the provisioning or dashboard session safely.
            </p>
          )}

          <div
            style={{
              marginTop: isTimeout ? '0.75rem' : '2rem',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '1.25rem',
            }}
          >
            {/* — Gold Glass "Log In" Button — */}
            <motion.div
              whileHover={{ scale: 1.045, y: -2 }}
              whileTap={{ scale: 0.96, y: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18 }}
              style={{ position: 'relative' }}
            >
              <Link
                to={signInPath}
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  minWidth: '190px',
                  padding: '1.05rem 2rem',
                  borderRadius: '22px',
                  background:
                    'linear-gradient(165deg, rgba(232, 200, 82, 0.85) 0%, rgba(183, 143, 28, 0.92) 55%, rgba(140, 108, 18, 0.95) 100%)',
                  backdropFilter: 'blur(20px) saturate(1.6)',
                  WebkitBackdropFilter: 'blur(20px) saturate(1.6)',
                  border: '1px solid rgba(255,225,120,0.45)',
                  boxShadow:
                    '0 1px 0 0 rgba(255,240,180,0.55) inset, 0 -2px 6px 0 rgba(120,90,0,0.3) inset, 0 8px 24px -4px rgba(180,140,20,0.45), 0 2px 8px rgba(0,0,0,0.35)',
                  color: '#1a1200',
                  textDecoration: 'none',
                  fontWeight: 800,
                  fontSize: '1rem',
                  letterSpacing: '0.015em',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.6rem',
                  cursor: 'pointer',
                }}
              >
                {/* Glass sheen highlight */}
                <span
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '50%',
                    borderRadius: '22px 22px 0 0',
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.08) 60%, transparent 100%)',
                    pointerEvents: 'none',
                  }}
                />
                <span style={{ position: 'relative', zIndex: 1 }}>Log In</span>
              </Link>
            </motion.div>

            {/* — Frosted Glass "Go Home" Button — */}
            <motion.div
              whileHover={{ scale: 1.045, y: -2 }}
              whileTap={{ scale: 0.96, y: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18 }}
              style={{ position: 'relative' }}
            >
              <Link
                to="/"
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  minWidth: '190px',
                  padding: '1.05rem 2rem',
                  borderRadius: '22px',
                  background:
                    'linear-gradient(165deg, rgba(255,255,255,0.18) 0%, rgba(180,180,200,0.12) 55%, rgba(120,120,140,0.14) 100%)',
                  backdropFilter: 'blur(24px) saturate(1.4)',
                  WebkitBackdropFilter: 'blur(24px) saturate(1.4)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  boxShadow:
                    '0 1px 0 0 rgba(255,255,255,0.25) inset, 0 -2px 6px 0 rgba(0,0,0,0.18) inset, 0 8px 24px -4px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.3)',
                  color: '#FFFFFF',
                  textDecoration: 'none',
                  fontWeight: 800,
                  fontSize: '1rem',
                  letterSpacing: '0.015em',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.65rem',
                  cursor: 'pointer',
                }}
              >
                {/* Glass sheen highlight */}
                <span
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '50%',
                    borderRadius: '22px 22px 0 0',
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.05) 60%, transparent 100%)',
                    pointerEvents: 'none',
                  }}
                />
                <Home size={17} style={{ position: 'relative', zIndex: 1 }} />
                <span style={{ position: 'relative', zIndex: 1 }}>Go Home</span>
              </Link>
            </motion.div>
          </div>
        </motion.div>
      </main>

      <footer
        style={{
          position: 'relative',
          zIndex: 1,
          padding: '0 1.5rem 2.5rem',
        }}
      >
        <div
          style={{
            maxWidth: '680px',
            margin: '0 auto',
            paddingTop: '1.25rem',
            borderTop: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem 1.5rem',
          }}
        >
          <div
            style={{
              color: 'rgba(255,255,255,0.48)',
              fontSize: '0.65rem',
              letterSpacing: '0.05em',
            }}
          >
            © {new Date().getFullYear()} Mind Light, PBC
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.9rem 1.2rem' }}>
            <Link to="/privacy" style={legalLinkStyle}>
              Privacy
            </Link>
            <Link to="/terms" style={legalLinkStyle}>
              Terms Of Service
            </Link>
            <Link to="/disclaimer" style={legalLinkStyle}>
              Disclaimer
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LogoutScreen;
