import React from 'react';
import { Link } from 'react-router';
import { FileText, ArrowRight } from 'lucide-react';
import { C } from './privacyStandardsStyles';

const LegalDocLink = ({ to, label }) => {
  return (
    <Link
      to={to}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.85rem 1.5rem',
        background: C.card,
        border: `1px solid ${C.border}`,
        borderRadius: '12px',
        color: C.text,
        fontSize: '0.88rem',
        fontWeight: 700,
        textDecoration: 'none',
        boxShadow: C.shadow,
        transition: 'transform 0.2s ease, border-color 0.2s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-1.5px)';
        e.currentTarget.style.borderColor = C.gold;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = C.border;
      }}
    >
      <FileText size={15} color={C.goldDeep} />
      {label}
      <ArrowRight size={13} style={{ marginLeft: '2px' }} />
    </Link>
  );
};

export default LegalDocLink;
