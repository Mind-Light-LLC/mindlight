import { neutralGlass } from '@styles/accentGlass';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

export function PhilCanvasPanelCard({
  title,
  isProcessing = false,
  children,
}: {
  title: string;
  isProcessing?: boolean;
  children: ReactNode;
}) {
  return (
    <motion.section
      animate={
        isProcessing
          ? {
              borderColor: [
                'rgba(15, 23, 42, 0.08)',
                'rgba(212, 175, 55, 0.4)',
                'rgba(15, 23, 42, 0.08)',
              ],
              boxShadow: [
                '0 0 0px rgba(212, 175, 55, 0)',
                '0 0 16px rgba(212, 175, 55, 0.15)',
                '0 0 0px rgba(212, 175, 55, 0)',
              ],
            }
          : {
              borderColor: 'rgba(15, 23, 42, 0.08)',
              boxShadow: '0 0 0px rgba(212, 175, 55, 0)',
            }
      }
      transition={isProcessing ? { repeat: Infinity, duration: 2, ease: 'easeInOut' } : {}}
      style={{
        borderRadius: '22px',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        background: String(neutralGlass().background),
        padding: '1rem',
        display: 'grid',
        gap: '0.75rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {isProcessing ? (
        <motion.div
          animate={{ x: ['-100%', '200%'] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }}
          style={{
            position: 'absolute',
            inset: '0 auto 0 0',
            width: '50%',
            background:
              'linear-gradient(90deg, transparent, rgba(212, 175, 55, 0.06), transparent)',
            pointerEvents: 'none',
          }}
        />
      ) : null}
      <div
        style={{
          fontSize: '0.74rem',
          fontWeight: 800,
          textTransform: 'uppercase',
          color: 'var(--ml-color-text-primary, #6B7280)',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {title}
      </div>
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </motion.section>
  );
}

export function PhilCanvasEmailPreview({
  label,
  draft,
}: {
  label: string;
  draft: { subject: string; body: string };
}) {
  return (
    <div style={{ display: 'grid', gap: '0.35rem' }}>
      <div
        style={{
          fontSize: '0.78rem',
          fontWeight: 800,
          color: 'var(--ml-color-text-muted, #111827)',
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: '0.74rem', color: 'var(--ml-color-text-muted, #5B6472)' }}>
        <strong>Subject:</strong> {draft.subject}
      </div>
      <div
        style={{
          fontSize: '0.74rem',
          lineHeight: 1.55,
          color: 'var(--ml-color-text-primary, #4B5563)',
          whiteSpace: 'pre-wrap',
          maxHeight: '7.2rem',
          overflow: 'hidden',
        }}
      >
        {draft.body}
      </div>
    </div>
  );
}
