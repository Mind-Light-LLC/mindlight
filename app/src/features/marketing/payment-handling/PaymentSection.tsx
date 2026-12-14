import React from 'react';
import { motion } from 'framer-motion';

// ─── Section Component ──────────────────────────────────────────
export interface PaymentMathItem {
  label: string;
  value: string;
  description: string;
}

export interface PaymentSectionProps {
  title: React.ReactNode;
  subtitle: React.ReactNode;
  content: React.ReactNode;
  icon: React.ReactNode;
  math: PaymentMathItem[];
  isLast: boolean;
  index?: number;
}

const PaymentSection = ({ title, subtitle, content, icon, math, isLast }: PaymentSectionProps) => (
  <motion.div
    initial={{ opacity: 0, y: 40 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-100px' }}
    transition={{ duration: 0.8 }}
    style={{
      maxWidth: '1100px',
      margin: '0 auto',
      padding: '8rem 2rem',
      borderBottom: isLast ? 'none' : '1px solid rgba(255,255,255,0.05)',
      position: 'relative',
      zIndex: 2,
    }}
  >
    <div style={{ textAlign: 'center', marginBottom: '4rem' }}>
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        whileInView={{ scale: 1, opacity: 1 }}
        viewport={{ once: true }}
        style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'center' }}
      >
        {icon}
      </motion.div>
      <h2
        style={{
          fontSize: '0.75rem',
          letterSpacing: '4px',
          color: '#D4AF37',
          marginBottom: '1rem',
          fontWeight: '800',
        }}
      >
        {title}
      </h2>
      <h3
        style={{
          fontSize: 'clamp(2rem, 4vw, 3rem)',
          fontWeight: '200',
          letterSpacing: '-0.02em',
          marginBottom: '1.5rem',
        }}
      >
        {subtitle}
      </h3>
      <p
        style={{
          maxWidth: '600px',
          margin: '0 auto',
          fontSize: '1.1rem',
          color: 'rgba(255,255,255,0.5)',
          lineHeight: '1.8',
        }}
      >
        {content}
      </p>
    </div>

    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '2rem',
      }}
    >
      {math.map((item, idx) => (
        <motion.div
          key={idx}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: idx * 0.1 + 0.3 }}
          style={{
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid rgba(212, 175, 55, 0.15)',
            padding: '3rem 2rem',
            borderRadius: '24px',
            textAlign: 'center',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
          }}
        >
          <div
            style={{
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.4)',
              marginBottom: '1.5rem',
              letterSpacing: '2px',
              fontWeight: '800',
            }}
          >
            {item.label.toUpperCase()}
          </div>
          <div
            style={{
              fontSize: '2.5rem',
              fontWeight: '700',
              color: '#D4AF37',
              marginBottom: '0.5rem',
            }}
          >
            {item.value}
          </div>
          <div style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.6)' }}>
            {item.description}
          </div>
        </motion.div>
      ))}
    </div>
  </motion.div>
);

export default PaymentSection;
