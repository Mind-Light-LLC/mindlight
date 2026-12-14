// receipt-door: exempt -- canonical Toast receipt door relocated to src/components/ui/Toast.tsx
/**
 * The receipt door (DR-007, DASHBOARD_CONTRACT C4).
 *
 * Every ORDINARY write in the workspace acknowledges through `useToast()`, on
 * success and on failure, and a write that half-landed says so through
 * `partial(message, detail)` instead of claiming success. GOVERNED writes
 * leave a staged-card receipt (`PhilStagedCommitCard`). Nothing else may
 * produce a toast (`scripts/audit/receipt_door_gate.mjs`).
 */
import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  CheckCircle,
  XCircle,
  AlertCircle,
  Info,
  X,
  Lock,
  Heart,
  type LucideIcon,
} from 'lucide-react';
import { playSound, type SoundType } from '@/lib/sound/soundEngine';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'permission';
export type ToastAccent = 'donors';
export interface ToastAction {
  label: string;
  onClick: () => void;
}
export interface ToastOptions {
  detail?: string;
  duration?: number;
  action?: ToastAction;
  accent?: ToastAccent;
}
export type ToastDurationOrOptions = number | ToastOptions;

export interface ToastApi {
  success: (message: string, durationOrOptions?: ToastDurationOrOptions) => number;
  error: (message: string, durationOrOptions?: ToastDurationOrOptions) => number;
  warning: (message: string, durationOrOptions?: ToastDurationOrOptions) => number;
  info: (message: string, durationOrOptions?: ToastDurationOrOptions) => number;
  permission: (message: string, durationOrOptions?: ToastDurationOrOptions) => number;
  partial: (message: string, detail: string, duration?: number) => number;
}

interface ToastRecord extends ToastOptions {
  id: number;
  message: string;
  type: ToastType;
  duration: number;
}

const ToastContext = createContext<ToastApi | null>(null);

const TOAST_SOUNDS: Record<ToastType, SoundType> = {
  success: 'success',
  error: 'error',
  warning: 'warning',
  info: 'info',
  permission: 'error',
};

const TONE_HUE: Record<ToastType, string> = {
  success: 'var(--ml-color-toast-success, #047857)',
  error: 'var(--ml-color-toast-danger, #dc2626)',
  warning: 'var(--ml-color-toast-warning, #9b5f00)',
  info: 'var(--ml-color-toast-info, #1572aa)',
  permission: 'var(--ml-color-toast-danger, #dc2626)',
};

const ACCENT_HUE: Record<ToastAccent, string> = { donors: 'var(--ml-color-toast-donors, #be185d)' };
const ACCENT_ICON: Record<ToastAccent, LucideIcon> = { donors: Heart };
const TONE_ICON: Record<ToastType, LucideIcon> = {
  success: CheckCircle,
  error: XCircle,
  warning: AlertCircle,
  info: Info,
  permission: Lock,
};

export const TOAST_TONES: Record<
  ToastType,
  { color: string; bgColor: string; borderColor: string }
> = Object.fromEntries(
  (Object.keys(TONE_HUE) as ToastType[]).map((type) => [
    type,
    {
      color: TONE_HUE[type],
      bgColor: `color-mix(in srgb, ${TONE_HUE[type]} 11%, transparent)`,
      borderColor: `color-mix(in srgb, ${TONE_HUE[type]} 22%, transparent)`,
    },
  ]),
) as Record<ToastType, { color: string; bgColor: string; borderColor: string }>;

const TONE_ROLE: Record<ToastType, 'status' | 'alert'> = {
  success: 'status',
  info: 'status',
  warning: 'alert',
  error: 'alert',
  permission: 'alert',
};

export const TOAST_THEME_VARS = {
  '--ml-color-toast-surface': '#ffffff',
  '--ml-color-toast-ink': '#111827',
  '--ml-color-toast-ink-muted': '#4b5563',
  '--ml-color-toast-border': 'rgba(17, 24, 39, 0.08)',
  '--ml-color-toast-close-well': 'rgba(17, 24, 39, 0.05)',
  '--ml-color-toast-shadow': '0 16px 40px rgba(20, 17, 11, 0.11), 0 2px 6px rgba(20, 17, 11, 0.05)',
  '--ml-color-toast-success': '#047857',
  '--ml-color-toast-warning': '#9b5f00',
  '--ml-color-toast-danger': '#dc2626',
  '--ml-color-toast-info': '#1572aa',
  '--ml-color-toast-donors': '#be185d',
} as React.CSSProperties;

export const TOAST_SURFACE = {
  card: 'var(--ml-color-toast-surface, #ffffff)',
  ink: 'var(--ml-color-toast-ink, #111827)',
  inkMuted: 'var(--ml-color-toast-ink-muted, #4b5563)',
  border: 'var(--ml-color-toast-border, rgba(17, 24, 39, 0.08))',
  closeWell: 'var(--ml-color-toast-close-well, rgba(17, 24, 39, 0.05))',
  shadow:
    'var(--ml-color-toast-shadow, 0 16px 40px rgba(20, 17, 11, 0.11), 0 2px 6px rgba(20, 17, 11, 0.05))',
} as const;

const DEFAULT_DURATION = 4500;
const PARTIAL_DURATION = 7000;

const CONTAINER_STYLE: React.CSSProperties = {
  position: 'fixed',
  top: '1rem',
  right: '1rem',
  zIndex: 99999,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
  pointerEvents: 'none',
};

const CARD_STYLE: React.CSSProperties = {
  ...TOAST_THEME_VARS,
  background: TOAST_SURFACE.card,
  border: `1px solid ${TOAST_SURFACE.border}`,
  borderRadius: '16px',
  padding: '0.95rem 1.15rem',
  minWidth: '320px',
  maxWidth: '440px',
  boxShadow: TOAST_SURFACE.shadow,
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.85rem',
  pointerEvents: 'auto',
  position: 'relative',
  overflow: 'hidden',
};

const CLOSE_STYLE: React.CSSProperties = {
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
};

function normalizeToastArgs(
  opts: ToastDurationOrOptions | undefined,
): Required<Pick<ToastOptions, 'duration'>> & Omit<ToastOptions, 'duration'> {
  if (typeof opts === 'number') return { duration: opts };
  if (opts && typeof opts === 'object') {
    const fallback = opts.action || opts.detail ? PARTIAL_DURATION : DEFAULT_DURATION;
    return { ...opts, duration: opts.duration ?? fallback };
  }
  return { duration: DEFAULT_DURATION };
}

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType, durationOrOptions?: ToastDurationOrOptions) => {
      const parsed = normalizeToastArgs(durationOrOptions);
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, type, ...parsed }]);
      playSound(TOAST_SOUNDS[type] ?? 'info');
      return id;
    },
    [],
  );

  const toast = useMemo<ToastApi>(
    () => ({
      success: (message, opts) => showToast(message, 'success', opts),
      error: (message, opts) => showToast(message, 'error', opts),
      warning: (message, opts) => showToast(message, 'warning', opts),
      info: (message, opts) => showToast(message, 'info', opts),
      permission: (message, opts) => showToast(message, 'permission', opts),
      partial: (message, detail, duration = PARTIAL_DURATION) =>
        showToast(message, 'warning', { detail, duration }),
    }),
    [showToast],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div style={CONTAINER_STYLE}>
        <AnimatePresence>
          {toasts.map((item) => (
            <ToastItem key={item.id} toast={item} onRemove={() => removeToast(item.id)} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

const ToastItem = ({ toast, onRemove }: { toast: ToastRecord; onRemove: () => void }) => {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (toast.duration <= 0 || paused) return undefined;
    const timer = window.setTimeout(onRemove, toast.duration);
    return () => window.clearTimeout(timer);
  }, [toast.duration, paused, onRemove]);

  const baseTone = TOAST_TONES[toast.type] ?? TOAST_TONES.info;
  const hue = toast.accent ? ACCENT_HUE[toast.accent] : baseTone.color;
  const badgeBg = toast.accent ? `color-mix(in srgb, ${hue} 11%, transparent)` : baseTone.bgColor;
  const Icon = toast.accent ? ACCENT_ICON[toast.accent] : (TONE_ICON[toast.type] ?? Info);

  return (
    <motion.div
      role={TONE_ROLE[toast.type] ?? 'status'}
      data-toast-type={toast.type}
      data-toast-accent={toast.accent}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: reduced ? 0 : 0.2 }}
      style={CARD_STYLE}
    >
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '11px',
          background: badgeBg,
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={18} color={hue} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <p
          style={{
            margin: 0,
            fontSize: '0.88rem',
            fontWeight: 700,
            color: TOAST_SURFACE.ink,
            lineHeight: 1.38,
          }}
        >
          {toast.message}
        </p>
        {toast.detail ? (
          <p
            style={{
              margin: '0.22rem 0 0',
              fontSize: '0.8rem',
              fontWeight: 500,
              color: TOAST_SURFACE.inkMuted,
              lineHeight: 1.45,
            }}
          >
            {toast.detail}
          </p>
        ) : null}
        {toast.action ? (
          <div style={{ marginTop: '0.55rem' }}>
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick();
                onRemove();
              }}
              style={{
                border: 'none',
                borderRadius: '999px',
                padding: '0.32rem 0.75rem',
                fontSize: '0.76rem',
                fontWeight: 700,
                background: badgeBg,
                color: hue,
                cursor: 'pointer',
              }}
            >
              {toast.action.label}
            </button>
          </div>
        ) : null}
      </div>

      <motion.button type="button" aria-label="Dismiss" onClick={onRemove} style={CLOSE_STYLE}>
        <X size={14} color="currentColor" />
      </motion.button>

      {toast.duration > 0 && (
        <motion.div
          aria-hidden
          initial={{ scaleX: 0 }}
          animate={{ scaleX: paused ? undefined : 1 }}
          transition={{ duration: toast.duration / 1000, ease: 'linear' }}
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: '2.5px',
            background: hue,
            transformOrigin: 'left',
            opacity: 0.7,
          }}
        />
      )}
    </motion.div>
  );
};

export const useToast = (): ToastApi => {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
};

export const PERMISSION_MESSAGES = {
  deleteCampaign:
    'Only founders, executive directors, and administrators can delete campaigns. Contact your administrator to request access.',
  archiveCampaign:
    'Only founders, executive directors, administrators, and development directors can archive campaigns. Contact your administrator to request access.',
  editCampaign:
    'Only founders, executive directors, administrators, and development directors can edit campaigns. Contact your administrator to request access.',
  createCampaign:
    'Only founders, executive directors, administrators, and development directors can create new campaigns. Contact your administrator to request access.',
  deleteGrant:
    'Only administrators can delete grant applications. Contact your administrator to request access.',
  viewFinancials:
    'Only administrators, executive directors, and board members can view financial data. Contact your administrator to request access.',
  manageTeam:
    'Only administrators and executive directors can manage team members. Contact your administrator to request access.',
  editSettings:
    'Only administrators can modify organization settings. Contact your administrator to request access.',
  exportData:
    'Only administrators and development directors can export data. Contact your administrator to request access.',
  deleteEvent:
    'Only administrators and event managers can delete events. Contact your administrator to request access.',
  publishEvent:
    'Only administrators and program managers can publish events. Contact your administrator to request access.',
  generic:
    "You don't have permission to perform this action. Contact your administrator for access.",
};
