import { useState } from 'react';
import { motion } from 'framer-motion';
import { C, FONT_STACK } from './tokens';
import type { DiscoveryMapFeature } from './discoveryMapFeatures';

interface FeatureCardProps extends DiscoveryMapFeature {
  index: number;
}

const FeatureCard = ({ icon, title, description, index }: FeatureCardProps) => {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.55, delay: index * 0.06 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: '1.75rem 1.35rem',
        background: hovered ? 'rgba(212, 175, 55, 0.05)' : 'rgba(255,255,255,0.02)',
        border: `1px solid ${hovered ? 'rgba(212, 175, 55, 0.22)' : C.border}`,
        borderRadius: 18,
        transition: 'all 0.35s ease',
        transform: hovered ? 'translateY(-3px)' : 'translateY(0)',
      }}
    >
      <div style={{ fontSize: '1.6rem', marginBottom: '0.85rem' }}>{icon}</div>
      <h3
        style={{
          fontSize: '1rem',
          fontWeight: 700,
          color: C.text,
          marginBottom: '0.55rem',
          fontFamily: FONT_STACK,
        }}
      >
        {title}
      </h3>
      <p
        style={{
          fontSize: '0.82rem',
          color: C.muted,
          lineHeight: 1.65,
          fontFamily: FONT_STACK,
          margin: 0,
        }}
      >
        {description}
      </p>
    </motion.div>
  );
};

export default FeatureCard;
