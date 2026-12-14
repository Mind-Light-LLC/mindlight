import React from 'react';
import { motion } from 'framer-motion';

import { light, dark, fonts } from '../brandKitTheme';

const GREEN = '#1F9D57';
const RED = '#C0392B';
const WORDMARK_BLACK = '/images/mind-light-logo.svg';
const WORDMARK_WHITE = '/images/mind-light-logo-white.svg';

interface Tile {
  label: string;
  bg: string;
  logo: string;
  logoStyle?: React.CSSProperties;
  frame?: boolean;
}

const DO_TILES: Tile[] = [
  { label: 'On light surfaces', bg: light.panel, logo: WORDMARK_BLACK },
  { label: 'On dark surfaces', bg: dark.bg, logo: WORDMARK_WHITE },
  { label: 'Keep clear space', bg: light.panel, logo: WORDMARK_BLACK, frame: true },
  { label: 'Hold full contrast', bg: light.paper, logo: WORDMARK_BLACK },
];

const DONT_TILES: Tile[] = [
  {
    label: 'Stretch or distort',
    bg: light.paper,
    logo: WORDMARK_BLACK,
    logoStyle: { transform: 'scaleX(1.45)' },
  },
  {
    label: 'Rotate or tilt',
    bg: light.paper,
    logo: WORDMARK_BLACK,
    logoStyle: { transform: 'rotate(12deg)' },
  },
  {
    label: 'Recolor the mark',
    bg: light.paper,
    logo: WORDMARK_BLACK,
    logoStyle: { filter: 'invert(45%) sepia(96%) saturate(1200%) hue-rotate(190deg)' },
  },
  {
    label: 'Drop on low contrast',
    bg: light.paper,
    logo: WORDMARK_BLACK,
    logoStyle: { opacity: 0.16 },
  },
];

const UsageTile = ({ tile, ok }: { tile: Tile; ok: boolean }) => {
  const accent = ok ? GREEN : RED;
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.25 }}
      style={{
        borderRadius: '12px',
        overflow: 'hidden',
        border: `1px solid ${ok ? 'rgba(31,157,87,0.25)' : 'rgba(192,57,43,0.22)'}`,
        background: light.panel,
      }}
    >
      <div
        style={{
          position: 'relative',
          height: '88px',
          background: tile.bg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}
      >
        <img src={tile.logo} alt="" style={{ height: '24px', width: 'auto', ...tile.logoStyle }} />
        {tile.frame && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '12px',
              border: `1px dashed rgba(184,134,11,0.45)`,
              borderRadius: '6px',
            }}
          />
        )}
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          padding: '0.65rem 0.8rem',
          borderTop: `1px solid ${light.lineSoft}`,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            background: accent,
            color: '#fff',
            fontSize: '0.62rem',
            fontWeight: 800,
            flexShrink: 0,
          }}
        >
          {ok ? '✓' : '✕'}
        </span>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: light.inkSoft }}>
          {tile.label}
        </span>
      </div>
    </motion.div>
  );
};

const UsageColumn = ({
  title,
  accent,
  tiles,
  ok,
}: {
  title: string;
  accent: string;
  tiles: Tile[];
  ok: boolean;
}) => (
  <div>
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.5rem',
        marginBottom: '1rem',
        fontSize: '0.7rem',
        fontWeight: 800,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: accent,
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '20px',
          height: '20px',
          borderRadius: '50%',
          border: `1.5px solid ${accent}`,
          fontSize: '0.7rem',
        }}
      >
        {ok ? '✓' : '✕'}
      </span>
      {title}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
      {tiles.map((t) => (
        <UsageTile key={t.label} tile={t} ok={ok} />
      ))}
    </div>
  </div>
);

// ── Do / Don't logo usage diagram ───────────────────────────────────
const LogoUsageDiagram = () => (
  <div>
    <div
      style={{
        fontSize: '0.65rem',
        fontWeight: 700,
        letterSpacing: '0.2em',
        color: light.faint,
        textTransform: 'uppercase',
        marginBottom: '1.25rem',
        fontFamily: fonts.sans,
      }}
    >
      Usage: do and don&apos;t
    </div>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
        gap: '2rem',
      }}
    >
      <UsageColumn title="Do" accent={GREEN} tiles={DO_TILES} ok />
      <UsageColumn title="Don't" accent={RED} tiles={DONT_TILES} ok={false} />
    </div>
  </div>
);

export default LogoUsageDiagram;
