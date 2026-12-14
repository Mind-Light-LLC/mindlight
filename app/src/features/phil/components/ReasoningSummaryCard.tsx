import { neutralGlass } from '@styles/accentGlass';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Compass } from 'lucide-react';
import type { PhilReasoningSummary } from './philReasoningSummary';

// Citations are surfaced by `PhilInlineCitations` (→ `PhilCitationPill`) rendered
// directly beneath the answer in `PhilAssistantMessageBody`. Rendering them a
// second time inside the "Show details" disclosure produced an inferior
// duplicate surface built from legacy `citation.url` / `citation.fileKind`, so
// this card intentionally does not render citations.
const ReasoningSummaryCard = ({
  reasoningSummary,
}: {
  reasoningSummary?: PhilReasoningSummary | null;
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!reasoningSummary) {
    return null;
  }

  // The v3 envelope sends a plain string; legacy turns send the structured
  // object. Split once here so every read below is against a declared field.
  const proseSummary = typeof reasoningSummary === 'string' ? reasoningSummary : null;
  const structured = typeof reasoningSummary === 'string' ? null : reasoningSummary;
  const sections = structured?.sections ?? [];
  const bullets = structured?.bullets ?? [];

  return (
    <div style={{ marginTop: '0.5rem' }}>
      <button
        onClick={() => setExpanded((current) => !current)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.35rem 0.7rem',
          background: 'rgba(212,175,55,0.06)',
          border: '1px solid rgba(212,175,55,0.18)',
          borderRadius: '999px',
          cursor: 'pointer',
          color: 'var(--ml-color-text-primary, #8a6a00)',
          fontSize: '0.72rem',
          fontWeight: '700',
        }}
      >
        <Compass size={13} />
        {structured?.title || 'What I checked'}
        <motion.span animate={{ rotate: expanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown size={13} />
        </motion.span>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -4 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -4 }}
            style={{
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                marginTop: '0.5rem',
                padding: '0.9rem 1rem',
                background: String(neutralGlass().background),
                border: '1px solid rgba(212,175,55,0.16)',
                borderRadius: '14px',
                fontSize: '0.78rem',
                lineHeight: '1.6',
                color: '#555',
              }}
            >
              {proseSummary ? (
                <div
                  style={{
                    color: 'var(--ml-color-text-primary, #3f3a32)',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {proseSummary}
                </div>
              ) : null}
              {structured?.summary && (
                <div
                  style={{
                    fontWeight: '700',
                    color: 'var(--ml-color-text-primary, #1a1a1a)',
                    marginBottom: '0.55rem',
                  }}
                >
                  {structured.summary}
                </div>
              )}
              {sections.length > 0 ? (
                <div style={{ display: 'grid', gap: '0.8rem' }}>
                  {sections.map((section) => (
                    <div
                      key={section.key || section.title}
                      style={{
                        padding: '0.75rem 0.8rem',
                        borderRadius: '12px',
                        background: String(neutralGlass().background),
                        border: '1px solid rgba(26,26,26,0.05)',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: '800',
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                          color: 'var(--ml-color-text-primary, #8a6a00)',
                          marginBottom: '0.45rem',
                        }}
                      >
                        {section.title}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {(section.items ?? []).map((item, index) => (
                          <div key={`${section.title}-${index}`}>• {item}</div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              {bullets.length > 0 && sections.length === 0 && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  {bullets.map((bullet, index) => (
                    <div key={`${bullet}-${index}`}>• {bullet}</div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ReasoningSummaryCard;
