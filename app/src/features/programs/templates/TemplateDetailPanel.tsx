import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { colors, typography } from '@styles/tokens';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { TemplateSurfacePreview } from './TemplateSurfacePreview';
import { TEMPLATE_USE_CASE_LABELS, type ProgramTemplate } from './types';

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      fontSize: '0.68rem',
      fontWeight: 800,
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      color: colors.textTertiary,
      marginBottom: '0.35rem',
    }}
  >
    {children}
  </div>
);

export type TemplateDetailPanelProps = {
  template: ProgramTemplate;
  onClose: () => void;
  onUse: (template: ProgramTemplate) => void;
};

/**
 * Full preview of one template: what it sets up, and the home it generates.
 *
 * Mounted only while a template is being previewed, so the overlay is
 * registered for the life of the component. The dialog role moved from the
 * scrim to the panel, where the focus trap lives.
 *
 * On the Modal contract since 2026-09-02 (D1.1b): portalled to `document.body`,
 * layered on the `modal` rung, focus trapped and restored, Escape closes the
 * topmost overlay only. The panel is untouched.
 */
export function TemplateDetailPanel({ template, onClose, onUse }: TemplateDetailPanelProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(true, depth);
  useScrollLock(true);
  useEscapeToClose(true, overlayId, onClose, true);
  useFocusTrap(true, dialogRef);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        role="presentation"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: resolvedZIndex,
          background: 'rgba(12,18,14,0.42)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
        }}
        onClick={onClose}
      >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${template.title} template`}
          tabIndex={-1}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 'min(900px, 100%)',
            maxHeight: '86vh',
            overflow: 'auto',
            background: 'var(--ml-color-bg-app, #faf7f0)',
            borderRadius: 22,
            padding: '1.5rem',
            fontFamily: typography.family,
            outline: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: colors.textTertiary }}>
                {TEMPLATE_USE_CASE_LABELS[template.useCase]}
              </div>
              <h2
                style={{
                  margin: '0.2rem 0 0.35rem',
                  fontFamily: typography.serif,
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  color: colors.textPrimary,
                }}
              >
                {template.title}
              </h2>
              <p style={{ margin: 0, fontSize: '0.9rem', color: colors.textSecondary }}>
                {template.tagline}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close preview"
              onClick={onClose}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4 }}
            >
              <X size={20} />
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '1.25rem',
              marginTop: '1.25rem',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <SectionLabel>Who it serves</SectionLabel>
                <div style={{ fontSize: '0.86rem', color: colors.textSecondary }}>
                  {template.populationServed}
                </div>
              </div>
              <div>
                <SectionLabel>Delivery phases</SectionLabel>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {template.deliveryPhases.map((phase) => (
                    <span
                      key={phase}
                      style={{
                        padding: '0.25rem 0.6rem',
                        borderRadius: 999,
                        background: 'rgba(20,30,22,0.05)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        color: colors.textSecondary,
                      }}
                    >
                      {phase}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <SectionLabel>Outcome targets it starts with</SectionLabel>
                {template.outcomes.map((outcome) => (
                  <div
                    key={outcome.metric}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      padding: '0.4rem 0',
                      borderBottom: '1px solid rgba(20,30,22,0.06)',
                      fontSize: '0.84rem',
                      color: colors.textSecondary,
                    }}
                  >
                    <span>{outcome.metric}</span>
                    <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{outcome.target}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <SectionLabel>The program home it builds</SectionLabel>
              <TemplateSurfacePreview template={template} />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.6rem',
              marginTop: '1.25rem',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.7rem 1.1rem',
                borderRadius: 12,
                border: '1px solid rgba(20,30,22,0.12)',
                background: 'transparent',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
                color: colors.textSecondary,
              }}
            >
              Back to templates
            </button>
            <button
              type="button"
              onClick={() => onUse(template)}
              style={{
                padding: '0.7rem 1.25rem',
                borderRadius: 12,
                border: 'none',
                background: colors.successDark,
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              Start a program from this
            </button>
          </div>
        </motion.div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
