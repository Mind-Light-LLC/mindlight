import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, ChevronDown } from 'lucide-react';
import { fmt, buildForm990Sections, type build990Data } from '../../utils/form990Utils';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../theme/financialGlassTheme';
const Form990PreFill = ({ data990 }: { data990: ReturnType<typeof build990Data> }) => {
  const [expandedPart, setExpandedPart] = useState<string | null>('Part I');
  const sections = buildForm990Sections(data990);
  const completeSections = sections.filter((s) => s.status === 'complete').length;

  return (
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '24px',
        padding: '2rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '14px',
              background: 'rgba(34, 197, 94,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FileText size={22} color="#22c55e" />
          </div>
          <div>
            <h3
              style={{
                fontSize: '1.1rem',
                fontWeight: '900',
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                margin: 0,
              }}
            >
              Form 990 Data
            </h3>
            <p
              style={{
                fontSize: '0.75rem',
                color: 'var(--ml-color-text-muted, #888)',
                margin: '0.15rem 0 0 0',
              }}
            >
              {data990.orgName} • EIN: {data990.ein}
            </p>
          </div>
        </div>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: '800',
            padding: '0.35rem 0.7rem',
            borderRadius: '8px',
            background: 'rgba(245,158,11,0.12)',
            color: 'var(--ml-color-warning, #B45309)',
          }}
        >
          {completeSections}/{sections.length} Drafted
        </span>
      </div>

      {Array.isArray(data990.estimatedLines) && data990.estimatedLines.length > 0 && (
        <div
          style={{
            padding: '0.9rem 1rem',
            marginBottom: '1.25rem',
            background: 'rgba(245,158,11,0.06)',
            border: '1px solid rgba(245,158,11,0.16)',
            borderRadius: '14px',
            fontSize: '0.75rem',
            lineHeight: '1.55',
            color: 'var(--ml-color-warning, #7c5a10)',
          }}
        >
          <strong style={{ color: 'var(--ml-color-warning, #92400e)' }}>Working-paper note:</strong>{' '}
          {data990.estimatedLines.join(' ')}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
          gap: '0.75rem',
          marginBottom: '1.5rem',
        }}
      >
        {[
          { label: 'Revenue', value: fmt(data990.totalRevenue), color: '#22c55e' },
          {
            label: 'Expenses',
            value: fmt(data990.totalExpenses),
            color: 'var(--ml-color-danger, #ef4444)',
          },
          { label: 'Net Assets', value: fmt(data990.netAssets), color: '#22c55e' },
          {
            label: 'Program %',
            value: `${data990.totalExpenses > 0 ? Math.round((data990.programExpenses / data990.totalExpenses) * 100) : 0}%`,
            color: '#22c55e',
          },
        ].map((stat, i) => (
          <div
            key={i}
            style={{
              padding: '0.75rem',
              background: `${stat.color}08`,
              border: `1px solid ${stat.color}15`,
              borderRadius: '12px',
            }}
          >
            <div
              style={{
                fontSize: '0.65rem',
                color: 'var(--ml-color-text-muted, #888)',
                fontWeight: '600',
                marginBottom: '0.2rem',
              }}
            >
              {stat.label}
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: '900', color: stat.color }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {sections.map((section) => {
          const isExpanded = expandedPart === section.part;
          return (
            <div
              key={section.part}
              style={{
                borderRadius: '14px',
                overflow: 'hidden',
                border: '1px solid rgba(0,0,0,0.04)',
              }}
            >
              <div
                onClick={() => setExpandedPart(isExpanded ? null : section.part)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setExpandedPart(isExpanded ? null : section.part);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                style={{
                  padding: '0.75rem 1rem',
                  background: FINANCIAL_NEUTRAL_SURFACE.background,
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: '800',
                      color: '#22c55e',
                      background: 'rgba(34, 197, 94,0.1)',
                      padding: '0.2rem 0.4rem',
                      borderRadius: '5px',
                    }}
                  >
                    {section.part}
                  </span>
                  <span
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: '700',
                      color: 'var(--ml-color-text-primary, #1a1a1a)',
                    }}
                  >
                    {section.title}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span
                    style={{
                      fontSize: '0.6rem',
                      fontWeight: '700',
                      padding: '0.15rem 0.4rem',
                      borderRadius: '5px',
                      background:
                        section.status === 'complete'
                          ? 'rgba(34, 197, 94,0.1)'
                          : 'rgba(245,158,11,0.1)',
                      color: section.status === 'complete' ? '#22c55e' : '#f59e0b',
                      textTransform: 'uppercase',
                    }}
                  >
                    {section.status === 'complete' ? 'Drafted' : 'Review'}
                  </span>
                  <motion.div animate={{ rotate: isExpanded ? 180 : 0 }}>
                    <ChevronDown size={14} color="var(--ml-color-border-subtle, #999)" />
                  </motion.div>
                </div>
              </div>
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div style={{ padding: '0 1rem 1rem' }}>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '1px',
                          background: FINANCIAL_NEUTRAL_SURFACE.background,
                          borderRadius: '10px',
                          overflow: 'hidden',
                        }}
                      >
                        {section.fields.map((field) => (
                          <div
                            key={field.line}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '32px minmax(0, 2fr) minmax(0, 1fr)',
                              overflowWrap: 'anywhere',
                              gap: '0.75rem',
                              padding: '0.6rem 0.8rem',
                              background: FINANCIAL_NEUTRAL_SURFACE.background,
                              alignItems: 'center',
                            }}
                          >
                            <span
                              style={{
                                fontSize: '0.65rem',
                                fontWeight: '700',
                                color: 'var(--ml-color-text-muted, #999)',
                              }}
                            >
                              Line {field.line}
                            </span>
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: '600',
                                color: 'var(--ml-color-text-primary, #444)',
                              }}
                            >
                              {field.label}
                            </span>
                            <span
                              style={{
                                textAlign: 'right',
                                fontSize: '0.8rem',
                                fontWeight: '800',
                                color: 'var(--ml-color-text-primary, #1a1a1a)',
                              }}
                            >
                              {field.type === 'currency' ? fmt(field.value) : field.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Form990PreFill;
