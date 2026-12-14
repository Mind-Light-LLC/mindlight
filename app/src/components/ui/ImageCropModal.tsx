import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ZoomIn, ZoomOut, RotateCcw, Check, X, Move } from 'lucide-react';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from './modal/useModalContract';
import {
  DEFAULT_CROP_OUTPUT,
  MAX_ZOOM,
  MIN_ZOOM,
  PREVIEW_SIZE,
  ZOOM_STEP,
  useCircularImageCrop,
} from './useCircularImageCrop';

/** The round icon controls: header close (32px) and the two zoom steps (36px). */
const roundControlStyle = (size: number): React.CSSProperties => ({
  width: `${size}px`,
  height: `${size}px`,
  borderRadius: '50%',
  border: '1px solid rgba(0,0,0,0.1)',
  background: '#f8f8f8',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  color: '#666',
});

/**
 * Circular avatar crop with pan, zoom, and face-aware initial framing when supported.
 *
 * On the Modal contract since 2026-09-02 (D1.1a): portalled to `document.body`
 * (it used to render inside the Settings column, a stacking context its
 * z-index could never leave), layered on the `modal` rung, labelled, focus
 * trapped and restored, Escape closes the topmost overlay only. The card is
 * untouched.
 */
type ImageCropModalProps = {
  file: File | null;
  onCrop: (croppedBlob: Blob) => void;
  onClose: () => void;
  cropSize?: number;
  title?: string;
};

const ImageCropModal = ({
  file,
  onCrop,
  onClose,
  cropSize = DEFAULT_CROP_OUTPUT,
  title = 'Adjust Image',
}: ImageCropModalProps) => {
  const crop = useCircularImageCrop({ file, cropSize, onCrop });
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isOpen = file !== null;
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, dialogRef);

  if (!file || typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(12px)',
            zIndex: resolvedZIndex,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
          }}
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', damping: 25 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: '28px',
              padding: '2rem',
              width: '100%',
              maxWidth: '420px',
              boxShadow: '0 40px 100px rgba(0,0,0,0.25)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '1.5rem',
              outline: 'none',
            }}
          >
            <div
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h3
                id={titleId}
                style={{
                  fontSize: '1.1rem',
                  fontWeight: '800',
                  color: '#1a1a1a',
                  margin: 0,
                }}
              >
                {title}
              </h3>
              <motion.button
                type="button"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                style={roundControlStyle(32)}
              >
                <X size={16} />
              </motion.button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.72rem',
                color: '#999',
                fontWeight: '500',
              }}
            >
              <Move size={12} />
              Drag to reposition • Scroll to zoom • Auto-centers on a face when supported
            </div>

            <div
              ref={crop.containerRef}
              onMouseDown={crop.handlePointerDown}
              onMouseMove={crop.handlePointerMove}
              onMouseUp={crop.handlePointerUp}
              onMouseLeave={crop.handlePointerUp}
              onTouchStart={crop.handlePointerDown}
              onTouchMove={crop.handlePointerMove}
              onTouchEnd={crop.handlePointerUp}
              onWheel={crop.handleWheel}
              style={{
                width: `${PREVIEW_SIZE}px`,
                height: `${PREVIEW_SIZE}px`,
                borderRadius: '50%',
                overflow: 'hidden',
                cursor: crop.dragging ? 'grabbing' : 'grab',
                position: 'relative',
                boxShadow: '0 0 0 4px rgba(212,175,55,0.15), 0 8px 32px rgba(0,0,0,0.08)',
              }}
            >
              <canvas
                ref={crop.canvasRef}
                style={{
                  width: `${PREVIEW_SIZE}px`,
                  height: `${PREVIEW_SIZE}px`,
                  display: 'block',
                }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
                width: '100%',
                maxWidth: `${PREVIEW_SIZE}px`,
              }}
            >
              <motion.button
                type="button"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => crop.setZoom(Math.max(MIN_ZOOM, crop.zoom - ZOOM_STEP))}
                style={{ ...roundControlStyle(36), flexShrink: 0 }}
              >
                <ZoomOut size={16} />
              </motion.button>

              <div style={{ flex: 1, position: 'relative', height: '6px' }}>
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: '#eee',
                    borderRadius: '3px',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${((crop.zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM)) * 100}%`,
                    background: 'linear-gradient(90deg, #D4AF37, #f0d060)',
                    borderRadius: '3px',
                    transition: 'width 0.1s ease',
                  }}
                />
                <input
                  type="range"
                  min={MIN_ZOOM * 100}
                  max={MAX_ZOOM * 100}
                  value={crop.zoom * 100}
                  onChange={(e) => crop.setZoom(Number(e.target.value) / 100)}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    opacity: 0,
                    cursor: 'pointer',
                    margin: 0,
                  }}
                />
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => crop.setZoom(Math.min(MAX_ZOOM, crop.zoom + ZOOM_STEP))}
                style={{ ...roundControlStyle(36), flexShrink: 0 }}
              >
                <ZoomIn size={16} />
              </motion.button>
            </div>

            <div
              style={{
                fontSize: '0.65rem',
                color: '#bbb',
                fontWeight: '700',
                letterSpacing: '0.05em',
              }}
            >
              {Math.round(crop.zoom * 100)}%
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', width: '100%' }}>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={crop.handleReset}
                style={{
                  flex: 1,
                  padding: '0.85rem',
                  background: '#f8f8f8',
                  border: '1.5px solid #e8e8e8',
                  borderRadius: '14px',
                  fontSize: '0.85rem',
                  fontWeight: '700',
                  color: '#666',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                }}
              >
                <RotateCcw size={15} /> Reset
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.02, boxShadow: '0 8px 24px rgba(212,175,55,0.3)' }}
                whileTap={{ scale: 0.98 }}
                onClick={crop.handleCrop}
                disabled={crop.saving}
                style={{
                  flex: 2,
                  padding: '0.85rem',
                  background: 'linear-gradient(135deg, #D4AF37, #f0d060)',
                  border: 'none',
                  borderRadius: '14px',
                  fontSize: '0.9rem',
                  fontWeight: '800',
                  color: '#000',
                  cursor: crop.saving ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  opacity: crop.saving ? 0.7 : 1,
                }}
              >
                <Check size={18} />
                {crop.saving ? 'Saving...' : 'Apply'}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default ImageCropModal;
