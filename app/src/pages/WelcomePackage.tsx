import { motion } from 'framer-motion';
import { resources, focusPoints } from './welcome-package/constants';
import ResourceCard from './welcome-package/ResourceCard';
import FocusPanel from './welcome-package/FocusPanel';
import { Sparkles } from 'lucide-react';

const WelcomePackage = () => {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#040404',
        color: '#fff',
        fontFamily: '"Outfit", sans-serif',
        padding: '0',
        position: 'relative',
        overflowX: 'hidden',
      }}
    >
      {/* Dynamic Background */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(circle at 50% -20%, rgba(212, 175, 55, 0.12) 0%, transparent 60%), radial-gradient(circle at 0% 100%, rgba(126, 181, 166, 0.05) 0%, transparent 40%)',
        }}
      />

      {/* Grid Pattern Overlay */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 1,
          pointerEvents: 'none',
          opacity: 0.1,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 10,
          maxWidth: '1400px',
          margin: '0 auto',
          padding: '120px 2rem 5rem',
        }}
      >
        {/* Top Header Section */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            marginBottom: '6rem',
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.75rem',
              background: 'rgba(212, 175, 55, 0.08)',
              padding: '0.6rem 1.4rem',
              borderRadius: '100px',
              border: '1px solid rgba(212, 175, 55, 0.2)',
              marginBottom: '2rem',
              backdropFilter: 'blur(10px)',
            }}
          >
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: '800',
                letterSpacing: '3px',
                color: '#D4AF37',
                textTransform: 'uppercase',
              }}
            >
              Staff Command Center
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            style={{
              fontSize: 'clamp(3rem, 8vw, 5rem)',
              fontWeight: '900',
              lineHeight: '1.1',
              marginBottom: '1.5rem',
              letterSpacing: '-0.03em',
            }}
          >
            Build the{' '}
            <span
              style={{
                background: 'linear-gradient(90deg, #D4AF37 0%, #F3D98A 50%, #D4AF37 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundSize: '200% auto',
                animation: 'gradientMove 3s linear infinite',
              }}
            >
              Future
            </span>{' '}
            of Impact.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            style={{
              fontSize: '1.4rem',
              color: 'rgba(255,255,255,0.5)',
              maxWidth: '750px',
              lineHeight: '1.6',
              fontWeight: '400',
            }}
          >
            Welcome to Mind Light. This is your internal gateway to every tool required to transform
            global philanthropy. No guesswork, just execution.
          </motion.p>
        </div>

        {/* Resources Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '2rem',
            marginBottom: '8rem',
          }}
        >
          {resources.map((res, i) => (
            <ResourceCard key={res.title} res={res} i={i} />
          ))}
        </div>

        {/* Focus Points Section */}
        <FocusPanel focusPoints={focusPoints} />

        {/* Footer */}
        <div
          style={{
            marginTop: '8rem',
            textAlign: 'center',
            borderTop: '1px solid rgba(255,255,255,0.05)',
            paddingTop: '4rem',
          }}
        >
          <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.3)', letterSpacing: '1px' }}>
            © 2026 MIND LIGHT, PBC // UNIFIED TERMINAL v2.4.0
          </p>
        </div>
      </div>

      <style>{`
        @keyframes gradientMove {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@100..900&display=swap');
      `}</style>
    </div>
  );
};

export default WelcomePackage;
