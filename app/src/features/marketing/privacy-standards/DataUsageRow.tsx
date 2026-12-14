import React from 'react';
import { Lock } from 'lucide-react';
import { C } from './privacyStandardsStyles';

const DataUsageRow = ({ title, description }) => {
  return (
    <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
      <div style={{ color: C.goldDeep, marginTop: '0.15rem' }}>
        <Lock size={18} />
      </div>
      <div>
        <h3
          style={{
            fontSize: '1.05rem',
            fontWeight: 700,
            margin: '0 0 0.25rem',
            color: C.text,
          }}
        >
          {title}
        </h3>
        <p style={{ fontSize: '0.88rem', lineHeight: 1.5, color: C.muted, margin: 0 }}>
          {description}
        </p>
      </div>
    </div>
  );
};

export default DataUsageRow;
