import { motion } from 'framer-motion';
import type { WelcomeFocusPoint } from './types';

interface FocusPanelProps {
  focusPoints: WelcomeFocusPoint[];
}

const FocusPanel = ({ focusPoints }: FocusPanelProps) => {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
        gap: '4rem',
        alignItems: 'center',
        padding: '6rem 4rem',
        background: 'rgba(255,255,255,0.01)',
        borderRadius: '48px',
        border: '1px solid rgba(255,255,255,0.03)',
        backdropFilter: 'blur(40px)',
      }}
    >
      <div>
        <h2 style={{ fontSize: '2.5rem', fontWeight: '900', marginBottom: '1.5rem' }}>
          First Day Protocol.
        </h2>
        <p
          style={{
            color: 'rgba(255,255,255,0.45)',
            lineHeight: '1.7',
            fontSize: '1.1rem',
            marginBottom: '2.5rem',
          }}
        >
          We don&apos;t do traditional onboarding. We hire builders who know where the tools are.
          Follow these core protocols to start contributing within hours.
        </p>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <div
            style={{
              padding: '12px 24px',
              background: '#D4AF37',
              borderRadius: '12px',
              color: '#000',
              fontWeight: '800',
              fontSize: '0.9rem',
              cursor: 'pointer',
            }}
          >
            Open Welcome Docs
          </div>
          <div
            style={{
              padding: '12px 24px',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '12px',
              color: '#fff',
              fontWeight: '800',
              fontSize: '0.9rem',
              cursor: 'pointer',
            }}
          >
            Join Slack
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        {focusPoints.map((point, index) => (
          <motion.div
            key={point.title}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.5 + index * 0.1 }}
            style={{ display: 'flex', gap: '1.5rem', alignItems: 'flex-start' }}
          >
            <div
              style={{
                marginTop: '0.25rem',
                padding: '10px',
                background: 'rgba(212, 175, 55, 0.1)',
                borderRadius: '10px',
                color: '#D4AF37',
              }}
            >
              {point.icon}
            </div>
            <div>
              <div
                style={{
                  fontSize: '0.65rem',
                  fontWeight: '900',
                  color: '#D4AF37',
                  letterSpacing: '2px',
                  marginBottom: '0.4rem',
                }}
              >
                {point.label}
              </div>
              <h4
                style={{
                  fontSize: '1.25rem',
                  fontWeight: '800',
                  color: '#fff',
                  marginBottom: '0.5rem',
                }}
              >
                {point.title}
              </h4>
              <p
                style={{
                  fontSize: '0.95rem',
                  color: 'rgba(255,255,255,0.4)',
                  lineHeight: '1.5',
                }}
              >
                {point.desc}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

export default FocusPanel;
