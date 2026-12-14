import React from 'react';
import { motion } from 'framer-motion';
import { Link2 } from 'lucide-react';
import { CRM_LOGOS } from './constants';

interface CrmConstellationProps {
  onConnect: () => void;
}

export const CrmConstellation = ({ onConnect }: CrmConstellationProps) => (
  <div style={{ textAlign: 'center', padding: '1.5rem 0.5rem' }}>
    {/* CRM Logo Constellation */}
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: '1rem',
        marginBottom: '2rem',
        padding: '0.5rem',
      }}
    >
      {CRM_LOGOS.map((crm) => (
        <motion.div
          key={crm.name}
          initial={{ opacity: 0, scale: 0.5, y: 20 }}
          animate={{
            opacity: 1,
            scale: 1,
            y: [0, -5, 0],
          }}
          transition={{
            opacity: { delay: crm.delay, duration: 0.4 },
            scale: { delay: crm.delay, duration: 0.4 },
            y: {
              delay: crm.delay + 0.5,
              duration: 3.5,
              repeat: Infinity,
              ease: 'easeInOut',
            },
          }}
          title={crm.name}
          style={{
            width: '88px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.5rem',
            cursor: 'default',
          }}
          whileHover={{ scale: 1.1 }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '16px',
              background: `${crm.color}08`,
              border: `1.5px solid ${crm.color}15`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              transition: 'border-color 0.3s, box-shadow 0.3s, background 0.3s',
            }}
          >
            <img
              src={crm.logo}
              alt={crm.name}
              style={{
                width: '42px',
                height: '42px',
                objectFit: 'contain',
                opacity: 0.55,
                transition: 'opacity 0.3s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.9')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.55')}
            />
          </div>
          <span
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: '#555',
              textAlign: 'center',
              lineHeight: 1.2,
            }}
          >
            {crm.name}
          </span>
        </motion.div>
      ))}
    </div>

    {/* Value Prop */}
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(212,175,55,0.05), rgba(212,175,55,0.01))',
        border: '1px solid rgba(212,175,55,0.12)',
        borderRadius: '14px',
        padding: '1.5rem',
        marginBottom: '1.5rem',
      }}
    >
      <div
        style={{
          fontSize: '0.8rem',
          fontWeight: '900',
          color: '#D4AF37',
          textTransform: 'uppercase',
          letterSpacing: '2px',
          marginBottom: '0.5rem',
        }}
      >
        FREE DATA PORTING
      </div>
      <p
        style={{
          fontSize: '0.95rem',
          color: '#444',
          margin: 0,
          lineHeight: '1.6',
          fontWeight: '500',
        }}
      >
        Import your entire donor history from any CRM —{' '}
        <strong style={{ color: '#1a1a1a' }}>no migration fees, ever.</strong>
      </p>
      <p
        style={{
          fontSize: '0.8rem',
          color: '#888',
          margin: '0.5rem 0 0 0',
          lineHeight: '1.5',
        }}
      >
        Your data belongs to you. We make switching effortless.
      </p>
    </div>

    <button
      onClick={onConnect}
      style={{
        padding: '0.9rem 2rem',
        background: '#1a1a1a',
        color: '#fff',
        border: 'none',
        borderRadius: '12px',
        fontWeight: '800',
        fontSize: '0.95rem',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.6rem',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
      }}
    >
      <Link2 size={16} /> Connect a CRM
    </button>
  </div>
);
