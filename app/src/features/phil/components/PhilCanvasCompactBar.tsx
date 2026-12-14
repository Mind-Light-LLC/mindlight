import React from 'react';
import { motion } from 'framer-motion';
import { ClipboardList, Loader2 } from 'lucide-react';
import { getPhilDomainRegistryEntry } from '../domain/philDomainRegistry';
import type { PhilIntakeFormV1 } from '../types';
import { PhilCanvasGoToTabLink } from './PhilCanvasGoToTabLink';

const previewPlain = (text: string | undefined, max: number) => {
  if (!text) return '';
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .trim()
    .slice(0, max);
};

/**
 * Single-line canvas strip when the thread only has guided intake (no campaign/comms/approvals/task).
 * Avoids mounting the full stacked {@link PhilCanvasPanel} for intake-only turns.
 */
export function PhilCanvasCompactBar({
  intakeForm,
  isProcessing = false,
}: {
  intakeForm: PhilIntakeFormV1;
  isProcessing?: boolean;
}) {
  const entry = getPhilDomainRegistryEntry(intakeForm.domainKey);
  const domainLabel = entry?.label || intakeForm.modeKey;
  const headline = intakeForm.title?.trim()
    ? previewPlain(intakeForm.title, 72)
    : `Guided intake · ${domainLabel}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 34 }}
      style={{
        width: '100%',
        minWidth: 0,
        marginTop: '0.35rem',
        padding: '0.68rem 0.9rem',
        borderRadius: '14px',
        border: isProcessing
          ? '1px solid rgba(212, 175, 55, 0.28)'
          : '1px solid rgba(255, 255, 255, 0.72)',
        background: isProcessing
          ? 'linear-gradient(135deg, rgba(255, 252, 245, 0.94), rgba(255, 255, 255, 0.78))'
          : 'linear-gradient(155deg, rgba(255, 255, 255, 0.88), rgba(252, 252, 250, 0.72))',
        backdropFilter: 'blur(18px) saturate(155%)',
        WebkitBackdropFilter: 'blur(18px) saturate(155%)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.45rem 0.75rem',
        boxShadow: isProcessing
          ? '0 0 0 1px rgba(212, 175, 55, 0.12), 0 14px 36px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255,255,255,0.9)'
          : '0 12px 32px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255,255,255,0.88)',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.42rem', minWidth: 0 }}>
        {isProcessing ? (
          <motion.span
            style={{ display: 'inline-flex' }}
            animate={{ rotate: 360 }}
            transition={{ duration: 0.85, repeat: Infinity, ease: 'linear' }}
            aria-hidden
          >
            <Loader2 size={16} color="var(--ml-color-text-primary, #8B6C2F)" strokeWidth={2.2} />
          </motion.span>
        ) : (
          <ClipboardList
            size={16}
            color="var(--ml-color-text-primary, #8B6C2F)"
            strokeWidth={2.2}
            aria-hidden
          />
        )}
        <span
          style={{
            fontSize: '0.78rem',
            fontWeight: 700,
            color: 'var(--ml-color-text-primary, #374151)',
            lineHeight: 1.35,
          }}
        >
          <span style={{ color: 'var(--ml-color-text-primary, #9CA3AF)', fontWeight: 600 }}>
            Working on:
          </span>{' '}
          <span style={{ color: 'var(--ml-color-text-primary, #111827)' }}>{headline}</span>
        </span>
      </span>
      <PhilCanvasGoToTabLink modeKey={intakeForm.modeKey} label={`Open ${domainLabel}`} />
    </motion.div>
  );
}
