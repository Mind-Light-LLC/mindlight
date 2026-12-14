import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';

export const ticketingTheme = {
  background: '#060608',
  surface: 'rgba(18, 18, 22, 0.82)',
  surfaceStrong: 'rgba(26, 26, 32, 0.94)',
  border: 'rgba(214, 184, 96, 0.22)',
  borderSoft: 'rgba(255, 255, 255, 0.08)',
  text: '#F7F0DD',
  muted: '#B7AE9A',
  gold: '#D6B860',
  goldSoft: 'rgba(214, 184, 96, 0.12)',
  success: '#50D49A',
  warning: '#F4A85A',
  danger: '#F06B67',
};

export const formatCurrency = (amount: number | string | null | undefined) =>
  `$${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const formatEventDateTime = (value: string | number | Date) =>
  new Date(value).toLocaleString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

export type StatusPillTone = 'default' | 'gold' | 'success' | 'warning' | 'danger';

interface StatusPillProps {
  children: React.ReactNode;
  tone?: StatusPillTone;
}

export const StatusPill = ({ children, tone = 'default' }: StatusPillProps) => {
  const tones: Record<StatusPillTone, React.CSSProperties> = {
    default: {
      background: 'rgba(255,255,255,0.06)',
      border: '1px solid rgba(255,255,255,0.08)',
      color: ticketingTheme.text,
    },
    gold: {
      background: ticketingTheme.goldSoft,
      border: `1px solid ${ticketingTheme.border}`,
      color: ticketingTheme.gold,
    },
    success: {
      background: 'rgba(80, 212, 154, 0.14)',
      border: '1px solid rgba(80, 212, 154, 0.22)',
      color: ticketingTheme.success,
    },
    warning: {
      background: 'rgba(244, 168, 90, 0.14)',
      border: '1px solid rgba(244, 168, 90, 0.22)',
      color: ticketingTheme.warning,
    },
    danger: {
      background: 'rgba(240, 107, 103, 0.14)',
      border: '1px solid rgba(240, 107, 103, 0.22)',
      color: ticketingTheme.danger,
    },
  };

  return (
    <span
      style={{
        ...tones[tone],
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.45rem 0.8rem',
        borderRadius: '999px',
        fontSize: '0.72rem',
        letterSpacing: '0.08em',
        fontWeight: 700,
        textTransform: 'uppercase',
      }}
    >
      {children}
    </span>
  );
};

interface TicketPanelProps {
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export const TicketPanel = ({ children, style }: TicketPanelProps) => (
  <motion.div
    initial={{ opacity: 0, y: 16 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    style={{
      background: `linear-gradient(180deg, ${ticketingTheme.surfaceStrong}, ${ticketingTheme.surface})`,
      border: `1px solid ${ticketingTheme.borderSoft}`,
      borderRadius: '28px',
      boxShadow: '0 24px 80px rgba(0,0,0,0.38)',
      backdropFilter: 'blur(22px)',
      padding: '1.5rem',
      ...style,
    }}
  >
    {children}
  </motion.div>
);

interface TicketMetricProps {
  label: React.ReactNode;
  value: React.ReactNode;
  accent?: string;
}

export const TicketMetric = ({ label, value, accent = ticketingTheme.gold }: TicketMetricProps) => (
  <div
    style={{
      borderRadius: '20px',
      padding: '1rem 1.1rem',
      background: 'rgba(255,255,255,0.04)',
      border: `1px solid ${ticketingTheme.borderSoft}`,
    }}
  >
    <div
      style={{
        color: ticketingTheme.muted,
        fontSize: '0.72rem',
        textTransform: 'uppercase',
        letterSpacing: '0.1em',
        marginBottom: '0.4rem',
      }}
    >
      {label}
    </div>
    <div style={{ color: accent, fontSize: '1.3rem', fontWeight: 800 }}>{value}</div>
  </div>
);

type TicketButtonVariant = 'primary' | 'secondary' | 'ghost';

interface TicketButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  variant?: TicketButtonVariant;
  style?: React.CSSProperties;
}

export const TicketButton = ({
  children,
  onClick,
  type = 'button',
  disabled = false,
  variant = 'primary',
  style,
}: TicketButtonProps) => {
  const variants: Record<TicketButtonVariant, React.CSSProperties> = {
    primary: {
      background: ticketingTheme.gold,
      color: '#120f08',
      border: `1px solid ${ticketingTheme.gold}`,
    },
    secondary: {
      background: 'rgba(255,255,255,0.04)',
      color: ticketingTheme.text,
      border: `1px solid ${ticketingTheme.borderSoft}`,
    },
    ghost: {
      background: 'transparent',
      color: ticketingTheme.text,
      border: `1px solid ${ticketingTheme.borderSoft}`,
    },
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={{
        ...variants[variant],
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.55rem',
        padding: '0.95rem 1.15rem',
        borderRadius: '16px',
        fontWeight: 700,
        fontSize: '0.92rem',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        transition: 'transform 160ms ease, opacity 160ms ease',
        ...style,
      }}
    >
      {children}
    </button>
  );
};

interface TicketingShellProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onBack?: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const TicketingShell = ({
  eyebrow,
  title,
  subtitle,
  onBack,
  actions,
  children,
}: TicketingShellProps) => (
  <div
    style={{
      minHeight: '100vh',
      background: `
        radial-gradient(circle at top left, rgba(214, 184, 96, 0.14), transparent 30%),
        radial-gradient(circle at top right, rgba(245, 136, 77, 0.08), transparent 24%),
        linear-gradient(180deg, #080809, #050506 58%, #080809)
      `,
      color: ticketingTheme.text,
      padding: '2rem 1.25rem 4rem',
      fontFamily: '"Manrope", sans-serif',
    }}
  >
    <div style={{ maxWidth: '1180px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1.8rem',
          flexWrap: 'wrap',
        }}
      >
        <div>
          {onBack ? (
            <button
              onClick={onBack}
              style={{
                background: 'transparent',
                border: 'none',
                color: ticketingTheme.muted,
                padding: 0,
                marginBottom: '0.9rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
                fontSize: '0.88rem',
              }}
            >
              <ArrowLeft size={16} />
              Back
            </button>
          ) : null}
          {eyebrow ? (
            <div
              style={{
                color: ticketingTheme.gold,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                fontSize: '0.72rem',
                fontWeight: 800,
                marginBottom: '0.8rem',
              }}
            >
              {eyebrow}
            </div>
          ) : null}
          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(2rem, 5vw, 4rem)',
              lineHeight: 0.95,
              letterSpacing: '-0.04em',
            }}
          >
            {title}
          </h1>
          {subtitle ? (
            <p
              style={{
                margin: '0.9rem 0 0',
                maxWidth: '760px',
                color: ticketingTheme.muted,
                fontSize: '1rem',
                lineHeight: 1.6,
              }}
            >
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>{actions}</div>
        ) : null}
      </div>

      {children}
    </div>
  </div>
);
