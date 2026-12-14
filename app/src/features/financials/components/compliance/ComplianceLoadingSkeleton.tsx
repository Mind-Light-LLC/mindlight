import React from 'react';
import { motion } from 'framer-motion';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../theme/financialGlassTheme';
const Shimmer = ({ width = '100%', height = '20px', radius = '8px' }) => (
  <motion.div
    animate={{ opacity: [0.4, 0.7, 0.4] }}
    transition={{ repeat: Infinity, duration: 1.5 }}
    style={{
      width,
      maxWidth: '100%',
      height,
      borderRadius: radius,
      background: 'rgba(34, 197, 94, 0.14)',
      backgroundSize: '200% 100%',
    }}
  />
);

const ComplianceLoadingSkeleton = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        borderRadius: '24px',
        padding: '2rem',
        border: '1px solid rgba(0,0,0,0.06)',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', alignItems: 'center' }}>
        <Shimmer width="140px" height="140px" radius="50%" />
        <div
          style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
        >
          <Shimmer width="200px" height="24px" />
          <Shimmer width="300px" height="16px" />
          <Shimmer width="250px" height="16px" />
        </div>
      </div>
    </div>
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        borderRadius: '24px',
        padding: '2rem',
        border: '1px solid rgba(0,0,0,0.06)',
      }}
    >
      <Shimmer width="250px" height="20px" />
      <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <Shimmer height="16px" />
        <Shimmer height="16px" />
        <Shimmer width="80%" height="16px" />
      </div>
    </div>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
        gap: '2rem',
      }}
    >
      <div
        style={{
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          borderRadius: '24px',
          padding: '2rem',
          border: '1px solid rgba(0,0,0,0.06)',
        }}
      >
        <Shimmer width="200px" height="20px" />
        <div
          style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
        >
          <Shimmer height="60px" radius="12px" />
          <Shimmer height="60px" radius="12px" />
          <Shimmer height="60px" radius="12px" />
        </div>
      </div>
      <div
        style={{
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          borderRadius: '24px',
          padding: '2rem',
          border: '1px solid rgba(0,0,0,0.06)',
        }}
      >
        <Shimmer width="200px" height="20px" />
        <div
          style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
        >
          <Shimmer height="30px" radius="8px" />
          <Shimmer height="30px" radius="8px" />
          <Shimmer height="30px" radius="8px" />
        </div>
      </div>
    </div>
  </div>
);

export default ComplianceLoadingSkeleton;
