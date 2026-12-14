import React from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, CheckCircle2, CalendarDays } from 'lucide-react';
import { formatDate } from './helpers';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

interface PhaseColors {
  bg: string;
  color: string;
  border: string;
}

interface PhaseCardHeaderProps {
  phase: any;
  index: number;
  status: string;
  isExpanded: boolean;
  colors: PhaseColors;
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  completedCount: number;
  totalCount: number;
  taskProgress: number;
  isEditingName: boolean;
  setIsEditingName: (value: boolean) => void;
  nameValue: string;
  setNameValue: (value: string) => void;
  nameInputRef: React.RefObject<HTMLInputElement>;
  handleSaveName: () => void;
  onToggleExpand: (id: any) => void;
}

const PhaseCardHeader = ({
  phase,
  index,
  status,
  isExpanded,
  colors,
  Icon,
  completedCount,
  totalCount,
  taskProgress,
  isEditingName,
  setIsEditingName,
  nameValue,
  setNameValue,
  nameInputRef,
  handleSaveName,
  onToggleExpand,
}: PhaseCardHeaderProps) => {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onToggleExpand(phase.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onToggleExpand(phase.id);
      }}
      style={{
        padding: '1.1rem 1.35rem',
        background: isExpanded ? colors.bg : 'transparent',
        display: 'flex',
        gap: '1rem',
        alignItems: 'center',
        cursor: 'pointer',
        transition: 'background 0.2s ease',
      }}
    >
      {/* Phase Icon + Number */}
      <div
        style={{
          width: '42px',
          height: '42px',
          borderRadius: '12px',
          background: isExpanded ? `${colors.color}15` : 'rgba(0,0,0,0.03)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          position: 'relative',
          border: `1.5px solid ${isExpanded ? `${colors.color}30` : 'transparent'}`,
          transition: 'all 0.3s ease',
        }}
      >
        {status === 'completed' ? (
          <CheckCircle2 size={20} color={colors.color} />
        ) : (
          <Icon size={20} color={colors.color} />
        )}
        <div
          style={{
            position: 'absolute',
            top: '-6px',
            right: '-6px',
            width: '18px',
            height: '18px',
            borderRadius: '50%',
            background:
              status === 'completed'
                ? 'var(--ml-color-status-success, #22c55e)'
                : status === 'active'
                  ? 'var(--ml-color-text-primary, #2563EB)'
                  : 'var(--ml-color-text-primary, #ddd)',
            color: '#fff',
            fontSize: '0.55rem',
            fontWeight: '900',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid #fff',
          }}
        >
          {index + 1}
        </div>
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.15rem',
            flexWrap: 'wrap',
          }}
        >
          {isEditingName ? (
            <div
              role="presentation"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              onClick={(e) => e.stopPropagation()}
            >
              <input
                ref={nameInputRef}
                value={nameValue}
                onChange={(e) => setNameValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveName();
                  if (e.key === 'Escape') {
                    setNameValue(phase.name);
                    setIsEditingName(false);
                  }
                }}
                onBlur={handleSaveName}
                style={{
                  fontSize: '0.95rem',
                  fontWeight: '700',
                  color: '#1a1a1a',
                  border: 'none',
                  borderBottom: '2px solid #2563EB',
                  outline: 'none',
                  background: 'transparent',
                  padding: '0 0 2px',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          ) : (
            <h4
              onDoubleClick={(e) => {
                e.stopPropagation();
                setIsEditingName(true);
              }}
              style={{
                fontSize: '0.95rem',
                fontWeight: '700',
                color: status === 'upcoming' ? '#999' : '#1a1a1a',
                margin: 0,
                cursor: 'text',
              }}
              title="Double-click to rename"
            >
              {phase.name}
            </h4>
          )}
          {phase.critical && status !== 'completed' && (
            <span
              style={{
                fontSize: '0.55rem',
                fontWeight: '800',
                padding: '0.12rem 0.4rem',
                background: 'rgba(239,68,68,0.08)',
                color: '#ef4444',
                borderRadius: '4px',
                textTransform: 'uppercase',
              }}
            >
              CRITICAL
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.72rem', color: '#999', fontWeight: '500' }}>
            {phase.duration}
          </span>
          {(phase.startDate || phase.endDate) && (
            <>
              <span style={{ fontSize: '0.72rem', color: 'var(--ml-color-text-primary, #ddd)' }}>
                •
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-primary, #2563EB)',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                }}
              >
                <CalendarDays size={11} />
                {phase.startDate ? formatDate(phase.startDate) : '—'}
                {' → '}
                {phase.endDate ? formatDate(phase.endDate) : '—'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Progress + Chevron */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div style={{ textAlign: 'right' }}>
          <div
            style={{
              fontSize: '0.82rem',
              fontWeight: '800',
              color:
                taskProgress === 1
                  ? 'var(--ml-color-status-success, #22c55e)'
                  : status === 'active'
                    ? colors.color
                    : 'var(--ml-color-text-muted, #aaa)',
            }}
          >
            {completedCount}/{totalCount} Tasks
          </div>
          <div
            style={{
              height: '4px',
              width: '65px',
              background: 'rgba(0,0,0,0.05)',
              borderRadius: '3px',
              marginTop: '0.3rem',
              overflow: 'hidden',
            }}
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${taskProgress * 100}%` }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              style={{
                height: '100%',
                ...(taskProgress === 1 ? accentGlass('#2563EB') : neutralGlass()),
                borderRadius: '3px',
              }}
            />
          </div>
        </div>
        <motion.div animate={{ rotate: isExpanded ? 90 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronRight size={18} color="#ccc" />
        </motion.div>
      </div>
    </div>
  );
};

export default PhaseCardHeader;
