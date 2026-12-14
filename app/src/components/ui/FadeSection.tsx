import React from 'react';
import { motion } from 'framer-motion';

export interface FadeSectionProps {
  children: React.ReactNode;
  delay?: number;
  style?: React.CSSProperties;
}

const FadeSection = ({ children, delay = 0, style = {} }: FadeSectionProps) => (
  <motion.div
    initial={{ opacity: 0, y: 40 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-60px' }}
    transition={{ duration: 0.8, delay, ease: [0.25, 0.46, 0.45, 0.94] }}
    style={style}
  >
    {children}
  </motion.div>
);

export default FadeSection;
