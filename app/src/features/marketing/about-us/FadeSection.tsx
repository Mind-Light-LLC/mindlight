import React, { type CSSProperties, type ReactNode } from 'react';
import { motion } from 'framer-motion';

import { aboutEase } from './aboutTheme';

export interface FadeSectionProps {
  children: ReactNode;
  delay?: number;
  style?: CSSProperties;
}

// ── Scroll-animated section wrapper ──────────────────────────────────
export const FadeSection = ({ children, delay = 0, style = {} }: FadeSectionProps) => (
  <motion.div
    initial={{ opacity: 0, y: 40 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-60px' }}
    transition={{ duration: 0.8, delay, ease: aboutEase }}
    style={style}
  >
    {children}
  </motion.div>
);
