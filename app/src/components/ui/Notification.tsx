import React, { useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { CheckCircle, XCircle, Info, X, type LucideIcon } from 'lucide-react';
import { TOAST_SURFACE, TOAST_THEME_VARS } from '@components/ui/Toast';

export type NotificationBannerType = 'success' | 'error' | 'info';

export interface NotificationProps {
  message: string;
  detail?: string;
  type?: NotificationBannerType | string;
  isOpen: boolean;
  onClose: () => void;
}

function resolveBannerType(value: string | undefined): NotificationBannerType {
  if (value === 'success' || value === 'error' || value === 'info') {
    return value;
  }
  return 'info';
}

const BANNER_HUE: Record<NotificationBannerType, string> = {
  success: 'var(--ml-color-toast-success, #047857)',
  error: 'var(--ml-color-toast-danger, #dc2626)',
  info: 'var(--ml-color-toast-info, #1572aa)',
};

const BANNER_ICON: Record<NotificationBannerType, LucideIcon> = {
  success: CheckCircle,
  error: XCircle,
  info: Info,
};

const Notification = ({
  message,
  detail,
  type = 'success',
  isOpen,
  onClose,
}: NotificationProps) => {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = window.setTimeout(() => {
      onClose();
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [isOpen, onClose]);

  const resolvedType = resolveBannerType(type);
  const hue = BANNER_HUE[resolvedType];
  const Icon = BANNER_ICON[resolvedType];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role={resolvedType === 'error' ? 'alert' : 'status'}
          initial={prefersReducedMotion ? { opacity: 1 } : { y: -24, opacity: 0 }}
          animate={{ y: 20, opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { y: -24, opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
          style={{
            ...TOAST_THEME_VARS,
            position: 'fixed',
            top: 0,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20000,
            background: TOAST_SURFACE.card,
            border: `1px solid ${TOAST_SURFACE.border}`,
            padding: '0.95rem 1.2rem',
            borderRadius: '16px',
            boxShadow: TOAST_SURFACE.shadow,
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.85rem',
            minWidth: '320px',
            maxWidth: '460px',
          }}
        >
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: `color-mix(in srgb, ${hue} 11%, transparent)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon size={18} color={hue} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: '0.9rem',
                color: TOAST_SURFACE.ink,
                fontWeight: 700,
                lineHeight: 1.38,
              }}
            >
              {message}
            </div>
            {detail ? (
              <div
                style={{
                  marginTop: '0.2rem',
                  fontSize: '0.8rem',
                  color: TOAST_SURFACE.inkMuted,
                  fontWeight: 500,
                  lineHeight: 1.45,
                }}
              >
                {detail}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={onClose}
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '8px',
              border: 'none',
              background: TOAST_SURFACE.closeWell,
              color: TOAST_SURFACE.inkMuted,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={14} color="currentColor" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Notification;
