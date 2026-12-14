import React, { useState } from 'react';
import { motion } from 'framer-motion';

import { light, gold, fonts } from '../brandKitTheme';

export interface ColorSwatchProps {
  hex: string;
  name: string;
  token: string;
  usage: string;
  delay: number;
}

// Relative luminance to decide black/white text on the swatch fill.
const isDarkFill = (hex: string): boolean => {
  const h = hex.replace('#', '');
  if (h.length < 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.6;
};

const ColorSwatch = ({ hex, name, token, usage, delay }: ColorSwatchProps) => {
  const [copied, setCopied] = useState(false);
  const onCopy = () => {
    void navigator.clipboard?.writeText(hex).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1100);
    });
  };
  const labelColor = isDarkFill(hex) ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.55)';

  return (
    <motion.button
      type="button"
      onClick={onCopy}
      aria-label={`Copy ${name} hex ${hex}`}
      initial={{ opacity: 0, scale: 0.95 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay }}
      whileHover={{ y: -6, boxShadow: '0 20px 45px rgba(28,28,24,0.12)' }}
      style={{
        textAlign: 'left',
        padding: 0,
        borderRadius: '16px',
        overflow: 'hidden',
        border: `1px solid ${light.line}`,
        background: light.panel,
        cursor: 'pointer',
        fontFamily: fonts.sans,
      }}
    >
      <div
        style={{
          height: '110px',
          background: hex,
          display: 'flex',
          alignItems: 'flex-end',
          padding: '0.75rem',
        }}
      >
        <span
          style={{
            fontSize: '0.6rem',
            fontWeight: 700,
            color: labelColor,
            letterSpacing: '0.05em',
            fontFamily: fonts.mono,
          }}
        >
          {copied ? 'COPIED' : hex}
        </span>
      </div>
      <div style={{ padding: '0.9rem 1rem' }}>
        <div
          style={{ fontSize: '0.85rem', fontWeight: 700, color: light.ink, marginBottom: '0.2rem' }}
        >
          {name}
        </div>
        <code
          style={{
            fontSize: '0.6rem',
            color: gold.label,
            fontFamily: fonts.mono,
            display: 'block',
            marginBottom: '0.35rem',
          }}
        >
          {token}
        </code>
        <div style={{ fontSize: '0.7rem', color: light.muted, lineHeight: 1.4 }}>{usage}</div>
      </div>
    </motion.button>
  );
};

export default ColorSwatch;
