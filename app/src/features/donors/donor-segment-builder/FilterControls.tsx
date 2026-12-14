import React from 'react';
import { motion } from 'framer-motion';
import { X, ChevronDown, ChevronRight } from 'lucide-react';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';

// ─── SECTION TOGGLE COMPONENT ─────────────────────────────────────────
export const SectionToggle = ({ id, label, icon: Icon, expandedSection, setExpandedSection }) => (
  <button
    onClick={() => setExpandedSection(expandedSection === id ? null : id)}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      padding: '0.75rem 0',
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      borderBottom: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
      <Icon size={16} color={DONORS_ACCENT} />
      <span style={{ fontSize: '0.85rem', fontWeight: '700', color: DONOR_WORKSPACE_TOKENS.ink }}>
        {label}
      </span>
    </div>
    {expandedSection === id ? (
      <ChevronDown size={14} color={DONOR_WORKSPACE_TOKENS.muted} />
    ) : (
      <ChevronRight size={14} color={DONOR_WORKSPACE_TOKENS.muted} />
    )}
  </button>
);

// ─── FILTER CHIP COMPONENT ────────────────────────────────────────────
export const FilterChip = ({ label, active, color = DONORS_ACCENT, onClick, onRemove }) => (
  <motion.button
    whileHover={{ scale: 1.02 }}
    whileTap={{ scale: 0.98 }}
    onClick={onClick}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.35rem',
      padding: '0.35rem 0.75rem',
      borderRadius: '8px',
      border: active
        ? `1.5px solid ${color}`
        : `1.5px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
      background: active ? `${color}10` : DONOR_WORKSPACE_TOKENS.card,
      color: active ? color : DONOR_WORKSPACE_TOKENS.muted,
      fontSize: '0.75rem',
      fontWeight: '700',
      cursor: 'pointer',
      transition: 'all 0.15s ease',
    }}
  >
    {label}
    {active && onRemove && (
      <X
        size={11}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        style={{ cursor: 'pointer' }}
      />
    )}
  </motion.button>
);

// ─── RANGE INPUT COMPONENT ────────────────────────────────────────────
interface RangeInputProps {
  label: string;
  _min?: number;
  _max?: number;
  value: number[];
  onChange: (value: number[]) => void;
  prefix?: string;
}

export const RangeInput = ({
  label,
  _min,
  _max,
  value,
  onChange,
  prefix: _prefix = '',
}: RangeInputProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
    <label
      style={{
        fontSize: '0.65rem',
        fontWeight: '700',
        color: 'var(--ml-color-text-muted, #888)',
        textTransform: 'uppercase',
      }}
    >
      {label}
    </label>
    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
      <input
        type="number"
        value={value[0] || ''}
        onChange={(e) => onChange([parseFloat(e.target.value) || 0, value[1]])}
        placeholder="Min"
        style={{
          width: '80px',
          padding: '0.4rem 0.6rem',
          borderRadius: '8px',
          border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
          background: DONOR_WORKSPACE_TOKENS.card,
          color: DONOR_WORKSPACE_TOKENS.ink,
          fontSize: '0.8rem',
          outline: 'none',
        }}
      />
      <span style={{ fontSize: '0.7rem', color: DONOR_WORKSPACE_TOKENS.faint }}>to</span>
      <input
        type="number"
        value={value[1] === Infinity ? '' : value[1] || ''}
        onChange={(e) =>
          onChange([value[0], e.target.value === '' ? Infinity : parseFloat(e.target.value) || 0])
        }
        placeholder="Max"
        style={{
          width: '80px',
          padding: '0.4rem 0.6rem',
          borderRadius: '8px',
          border: `1px solid ${DONOR_WORKSPACE_TOKENS.borderSubtle}`,
          background: DONOR_WORKSPACE_TOKENS.card,
          color: DONOR_WORKSPACE_TOKENS.ink,
          fontSize: '0.8rem',
          outline: 'none',
        }}
      />
    </div>
  </div>
);
