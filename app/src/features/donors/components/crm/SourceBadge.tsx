import React from 'react';
import { getSourceConfig } from '../../utils/sourceConfig';

const SourceBadge = ({ source }) => {
  const config = getSourceConfig(source);
  const Icon = config.icon;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.25rem 0.65rem',
        background: config.bg,
        border: `1px solid ${config.color}20`,
        borderRadius: '8px',
        fontSize: '0.7rem',
        fontWeight: '700',
        color: config.color,
        whiteSpace: 'nowrap',
      }}
    >
      <Icon size={11} />
      {config.label}
    </span>
  );
};

export default SourceBadge;
