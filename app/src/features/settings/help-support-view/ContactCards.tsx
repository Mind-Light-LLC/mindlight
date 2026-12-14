import { lazy, Suspense, useState } from 'react';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { motion } from 'framer-motion';
import { Activity, Clock, ExternalLink, Mail, MessageSquare, Sparkles } from 'lucide-react';

// eslint-disable-next-line no-restricted-syntax -- split MindLightScheduler out of the help & support chunk until Support Request opens.
const loadMindLightScheduler = () => import('@features/marketing');
const LazyMindLightScheduler = lazy(() =>
  loadMindLightScheduler().then((m) => ({ default: m.MindLightScheduler })),
);

const SUPPORT_CALENDLY_URL = 'https://calendly.com/dishant-mindlight/30min';

const ContactCards = () => {
  const [showSupportScheduler, setShowSupportScheduler] = useState(false);

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
          gap: '1rem',
          marginBottom: showSupportScheduler ? '1rem' : '2.5rem',
        }}
      >
        <motion.button
          type="button"
          whileHover={{ y: -4, boxShadow: '0 12px 32px rgba(0,0,0,0.1)' }}
          whileTap={{ scale: 0.98 }}
          onClick={() => window.open('mailto:contact@mindlight.studio', '_blank')}
          style={{
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: '16px',
            padding: '1.5rem',
            cursor: 'pointer',
            textAlign: 'left',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            transition: 'all 0.25s ease',
          }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #3498DB, #2980B9)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Mail size={20} color="#fff" />
          </div>
          <div style={{ fontWeight: '700', fontSize: '0.9rem', color: T.ink }}>Email Us</div>
          <div style={{ fontSize: '0.75rem', color: T.muted }}>contact@mindlight.studio</div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.7rem',
              color: T.gold,
              fontWeight: '600',
              marginTop: 'auto',
            }}
          >
            <Clock size={12} /> Direct reply from the team
          </div>
        </motion.button>

        <motion.button
          type="button"
          aria-expanded={showSupportScheduler}
          whileHover={{ y: -4, boxShadow: '0 12px 32px rgba(0,0,0,0.1)' }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowSupportScheduler((prev) => !prev)}
          style={{
            background: T.card,
            border: showSupportScheduler ? `1px solid ${T.gold}` : `1px solid ${T.borderSubtle}`,
            borderRadius: '16px',
            padding: '1.5rem',
            cursor: 'pointer',
            textAlign: 'left',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            transition: 'all 0.25s ease',
          }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #22C55E, #16A34A)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MessageSquare size={20} color="#fff" />
          </div>
          <div style={{ fontWeight: '700', fontSize: '0.9rem', color: T.ink }}>Support Request</div>
          <div style={{ fontSize: '0.75rem', color: T.muted }}>
            Book a 1-on-1 call with the Mind Light team
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.7rem',
              color: T.success,
              fontWeight: '600',
              marginTop: 'auto',
            }}
          >
            <Sparkles size={12} /> Included for all plans
          </div>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -4, boxShadow: '0 12px 32px rgba(0,0,0,0.1)' }}
          whileTap={{ scale: 0.98 }}
          onClick={() => window.open('/status', '_blank', 'noopener,noreferrer')}
          style={{
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: '16px',
            padding: '1.5rem',
            cursor: 'pointer',
            textAlign: 'left',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            transition: 'all 0.25s ease',
          }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #0D9488, #0F766E)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Activity size={20} color="#fff" />
          </div>
          <div style={{ fontWeight: '700', fontSize: '0.9rem', color: T.ink }}>System Status</div>
          <div style={{ fontSize: '0.75rem', color: T.muted }}>
            Live workspace, database, and Phil uptime
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.7rem',
              color: T.ink,
              fontWeight: '600',
              marginTop: 'auto',
            }}
          >
            <ExternalLink size={12} /> Open status page
          </div>
        </motion.button>
      </div>

      {showSupportScheduler && (
        <div style={{ marginBottom: '2.5rem' }}>
          <Suspense fallback={null}>
            <LazyMindLightScheduler
              calendlyUrl={SUPPORT_CALENDLY_URL}
              title="Support session · Choose a time"
              tone="auto"
              onClose={() => setShowSupportScheduler(false)}
              iframeTitle="Mind Light Support Scheduling"
            />
          </Suspense>
        </div>
      )}
    </>
  );
};

export default ContactCards;
