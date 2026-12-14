import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { ExpandedStencilSurface, type CardModule } from '@features/widgets';

const SHEET_BACKDROP: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  zIndex: 98,
  background: 'rgba(13, 16, 20, 0.34)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 22,
};

const SHEET_PANEL: React.CSSProperties = {
  width: 'min(580px, 100%)',
  maxHeight: '88%',
  overflowY: 'auto',
  borderRadius: 20,
  background: '#ffffff',
  color: '#09090b',
  border: '1px solid rgba(24, 24, 27, 0.12)',
  boxShadow: '0 28px 68px rgba(9, 9, 11, 0.26)',
  padding: '18px 20px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
};

const CLOSE_BTN: React.CSSProperties = {
  border: '1px solid rgba(24, 24, 27, 0.14)',
  borderRadius: 999,
  width: 30,
  height: 30,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#faf8f2',
  color: '#18181b',
  cursor: 'pointer',
};

export interface InLaptopSheetsProps {
  openCardModule?: CardModule | null;
  onCloseCard?: () => void;
  resolvedInfo: { title: string; rows: ReadonlyArray<[string, string]> } | null;
  onCloseInfo: () => void;
}

export function InLaptopSheets({
  openCardModule,
  onCloseCard,
  resolvedInfo,
  onCloseInfo,
}: InLaptopSheetsProps): JSX.Element | null {
  return (
    <>
      {openCardModule ? (
        <motion.div
          role="dialog"
          aria-modal="false"
          aria-label={openCardModule.card.title}
          data-testid="in-laptop-card-sheet"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16 }}
          onClick={() => onCloseCard?.()}
          style={SHEET_BACKDROP}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={SHEET_PANEL}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                paddingBottom: 10,
                borderBottom: '1px solid rgba(24, 24, 27, 0.08)',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#8f6b21',
                    marginBottom: 2,
                  }}
                >
                  {openCardModule.card.page} · Live workspace record
                </div>
                <strong
                  style={{ fontSize: 16, color: '#09090b', fontFamily: 'Fraunces, Georgia, serif' }}
                >
                  {openCardModule.card.title}
                </strong>
              </div>
              <button
                type="button"
                aria-label="Close card details"
                onClick={() => onCloseCard?.()}
                style={CLOSE_BTN}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <ExpandedStencilSurface
              stencil={openCardModule.expanded}
              context={{
                card: openCardModule.card,
                page: openCardModule.card.page,
                visibility: 'full',
                collapse: () => onCloseCard?.(),
                open: () => undefined,
              }}
              title={openCardModule.card.title}
              icon={openCardModule.icon}
              page={openCardModule.card.page}
              placement="embedded"
            />
          </motion.div>
        </motion.div>
      ) : null}

      {resolvedInfo ? (
        <motion.div
          role="dialog"
          aria-modal="false"
          aria-label={resolvedInfo.title}
          data-testid="in-laptop-info-sheet"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16 }}
          onClick={onCloseInfo}
          style={{ ...SHEET_BACKDROP, zIndex: 99 }}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={SHEET_PANEL}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                paddingBottom: 10,
                borderBottom: '1px solid rgba(24, 24, 27, 0.08)',
              }}
            >
              <strong style={{ fontSize: 15, color: '#09090b' }}>{resolvedInfo.title}</strong>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onCloseInfo}
                style={CLOSE_BTN}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              {resolvedInfo.rows.map(([label, val]) => (
                <div
                  key={label}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: '#faf8f2',
                    border: '1px solid rgba(24, 24, 27, 0.1)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <strong style={{ color: '#09090b' }}>{label}</strong>
                  <span style={{ color: '#15803d', fontWeight: 600 }}>{val}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </>
  );
}
