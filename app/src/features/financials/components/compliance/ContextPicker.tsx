import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Layers, ChevronDown, X as XIcon, Check } from 'lucide-react';
import { isProgramWebsiteImported } from '@features/programs';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../theme/financialGlassTheme';
const ContextPicker = ({
  CATEGORIES,
  contextData,
  selectedItems,
  totalSelected,
  toggleItem,
  selectAllInCategory,
  clearAll,
  loading: ctxLoading,
}) => {
  const [activeCategory, setActiveCategory] = useState(null);
  const [expanded, setExpanded] = useState(false);

  if (ctxLoading) return null;

  const hasAnyData = Object.values(contextData as Record<string, unknown[]>).some(
    (arr) => arr.length > 0,
  );
  if (!hasAnyData) return null;

  return (
    <div
      style={{
        borderRadius: '18px',
        border: '1px solid rgba(0,0,0,0.06)',
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '1rem 1.5rem',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Layers size={17} color="#22c55e" />
          <span
            style={{
              fontSize: '0.85rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, #111)',
            }}
          >
            Include Context
          </span>
          <span
            style={{
              fontSize: '0.55rem',
              fontWeight: '800',
              padding: '0.2rem 0.5rem',
              borderRadius: '6px',
              background: totalSelected > 0 ? 'rgba(34, 197, 94,0.12)' : 'rgba(0,0,0,0.04)',
              color: totalSelected > 0 ? '#059669' : 'var(--ml-color-text-muted, #999)',
            }}
          >
            {totalSelected > 0 ? `${totalSelected} selected` : 'Add programs, events, grants…'}
          </span>
        </div>
        <ChevronDown
          size={16}
          color="var(--ml-color-border-subtle, #999)"
          style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        />
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            style={{ overflow: 'hidden' }}
          >
            {/* Category pills */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.4rem',
                padding: '0 1.5rem 0.75rem',
              }}
            >
              {CATEGORIES.filter((cat) => (contextData[cat.key] || []).length > 0).map((cat) => {
                const count = (contextData[cat.key] || []).length;
                const selectedCount = (selectedItems[cat.key] || []).length;
                const isActive = activeCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    onClick={() => setActiveCategory(isActive ? null : cat.key)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.7rem',
                      borderRadius: '20px',
                      background: isActive ? `${cat.color}15` : 'rgba(0,0,0,0.03)',
                      border: `1px solid ${isActive ? `${cat.color}40` : 'rgba(0,0,0,0.06)'}`,
                      color: isActive ? cat.color : 'var(--ml-color-text-muted, #666)',
                      fontSize: '0.7rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    <span>{cat.emoji}</span>
                    <span>{cat.label}</span>
                    <span
                      style={{
                        fontSize: '0.55rem',
                        fontWeight: '800',
                        padding: '0.1rem 0.35rem',
                        borderRadius: '8px',
                        background: selectedCount > 0 ? `${cat.color}20` : 'rgba(0,0,0,0.06)',
                        color: selectedCount > 0 ? cat.color : 'var(--ml-color-text-muted, #aaa)',
                      }}
                    >
                      {selectedCount}/{count}
                    </span>
                  </button>
                );
              })}

              {totalSelected > 0 && (
                <button
                  onClick={clearAll}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    padding: '0.35rem 0.6rem',
                    borderRadius: '20px',
                    background: 'rgba(239,68,68,0.06)',
                    border: '1px solid rgba(239,68,68,0.15)',
                    color: 'var(--ml-color-danger, #ef4444)',
                    fontSize: '0.6rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  <XIcon size={11} /> Clear all
                </button>
              )}
            </div>

            {/* Item list for active category */}
            <AnimatePresence mode="wait">
              {activeCategory && (
                <motion.div
                  key={activeCategory}
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  style={{ padding: '0 1.5rem 1.25rem' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.5rem',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: '700',
                        color: 'var(--ml-color-text-muted, #999)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                      }}
                    >
                      {CATEGORIES.find((c) => c.key === activeCategory)?.label}
                    </span>
                    <button
                      onClick={() => selectAllInCategory(activeCategory)}
                      style={{
                        fontSize: '0.6rem',
                        fontWeight: '700',
                        color: '#22c55e',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      Select all
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.3rem',
                      maxHeight: '200px',
                      overflowY: 'auto',
                    }}
                  >
                    {(contextData[activeCategory] || []).map((item) => {
                      const isSelected = (selectedItems[activeCategory] || []).includes(item.id);
                      const catColor =
                        CATEGORIES.find((c) => c.key === activeCategory)?.color ||
                        'var(--ml-color-border-subtle, #666)';
                      return (
                        <button
                          key={item.id}
                          onClick={() => toggleItem(activeCategory, item.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '10px',
                            background: isSelected ? `${catColor}08` : 'rgba(0,0,0,0.015)',
                            border: `1px solid ${isSelected ? `${catColor}25` : 'rgba(0,0,0,0.04)'}`,
                            cursor: 'pointer',
                            textAlign: 'left',
                            width: '100%',
                            transition: 'all 0.15s',
                          }}
                        >
                          <div
                            style={{
                              width: '18px',
                              height: '18px',
                              borderRadius: '5px',
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: isSelected ? catColor : 'rgba(0,0,0,0.06)',
                              transition: 'all 0.15s',
                            }}
                          >
                            {isSelected && <Check size={11} color="#fff" strokeWidth={3} />}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '0.78rem',
                                fontWeight: '600',
                                color: 'var(--ml-color-text-primary, #222)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {item.title}
                              {activeCategory === 'programs' &&
                                item.raw &&
                                typeof item.raw === 'object' &&
                                isProgramWebsiteImported(
                                  item.raw as { kpis?: unknown; workspace_config?: unknown },
                                ) && (
                                  <span
                                    style={{
                                      marginLeft: '0.35rem',
                                      fontSize: '0.58rem',
                                      fontWeight: 800,
                                      padding: '0.08rem 0.35rem',
                                      borderRadius: '5px',
                                      background: 'rgba(5,150,105,0.12)',
                                      color: '#047857',
                                      verticalAlign: 'middle',
                                    }}
                                  >
                                    Imported
                                  </span>
                                )}
                            </div>
                            {(item.subtitle || item.detail) && (
                              <div
                                style={{
                                  fontSize: '0.65rem',
                                  color: 'var(--ml-color-text-muted, #999)',
                                  marginTop: '0.1rem',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {item.subtitle}
                                {item.subtitle && item.detail ? ' · ' : ''}
                                {item.detail}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ContextPicker;
