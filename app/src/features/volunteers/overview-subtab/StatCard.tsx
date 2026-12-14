import React from 'react';

interface StatCardProps {
  title: React.ReactNode;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  loading?: boolean;
}

const COL: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  minWidth: 0,
};

const LABEL: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.1em',
  color: 'var(--ml-color-text-muted)',
  textTransform: 'uppercase',
};

const VAL: React.CSSProperties = {
  fontSize: '26px',
  fontWeight: 800,
  letterSpacing: '-0.02em',
  lineHeight: 1,
  color: 'var(--ml-color-text-primary)',
};

const SUB: React.CSSProperties = {
  fontSize: '12px',
  color: 'var(--ml-color-text-muted)',
};

const StatCard = ({ title, value, subtitle, loading }: StatCardProps) => (
  <div style={COL}>
    <div style={LABEL}>{title}</div>
    <div style={VAL}>{loading ? '—' : value}</div>
    {subtitle && <div style={SUB}>{subtitle}</div>}
  </div>
);

export default StatCard;
