import React from 'react';
import { motion } from 'framer-motion';
import { MailCheck, RefreshCw, X } from 'lucide-react';
import { api } from '@api';

interface EmailVerificationBannerProps {
  email?: string | null;
}

const EmailVerificationBanner = ({ email }: EmailVerificationBannerProps) => {
  const [isVisible, setIsVisible] = React.useState(true);
  const [isSending, setIsSending] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  if (!email || !isVisible) return null;

  const handleResend = async () => {
    setIsSending(true);
    setMessage(null);

    try {
      const redirectTo =
        typeof window !== 'undefined' ? window.location.href : 'https://mindlight.studio/dashboard';
      const { error } = await api.supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: redirectTo,
        },
      });

      if (error) throw error;
      setMessage('Verification email sent. Check your inbox for the Mind Light email.');
    } catch (error) {
      setMessage(
        (error as Error)?.message || 'We could not send the verification email right now.',
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      style={{
        background: 'linear-gradient(90deg, #FFF8E1 0%, #FAF2D0 100%)',
        color: '#3E2F00',
        padding: '0.85rem 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        borderBottom: '1px solid rgba(212, 175, 55, 0.25)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', minWidth: 0 }}>
        <div
          style={{
            background: 'rgba(212, 175, 55, 0.16)',
            padding: '0.45rem',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <MailCheck size={16} color="#8A6F1F" />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 800 }}>
            Verify your email to finish securing this dashboard
          </div>
          <div style={{ fontSize: '0.77rem', color: '#6D5620', lineHeight: 1.5 }}>
            You can keep working now. We&apos;ll keep this workspace active, but please verify{' '}
            <strong>{email}</strong> for account recovery and trusted notifications.
          </div>
          {message && (
            <div style={{ marginTop: '0.3rem', fontSize: '0.75rem', color: '#7A5B00' }}>
              {message}
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
        <button
          onClick={handleResend}
          disabled={isSending}
          style={{
            background: '#111',
            color: '#fff',
            border: 'none',
            borderRadius: '999px',
            padding: '0.55rem 0.9rem',
            fontSize: '0.74rem',
            fontWeight: 800,
            cursor: isSending ? 'progress' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            opacity: isSending ? 0.72 : 1,
          }}
        >
          <RefreshCw size={14} />
          {isSending ? 'Sending...' : 'Send verification email'}
        </button>
        <button
          onClick={() => setIsVisible(false)}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#8A6F1F',
            cursor: 'pointer',
            padding: '0.25rem',
            display: 'flex',
            alignItems: 'center',
          }}
          aria-label="Dismiss email verification banner"
        >
          <X size={16} />
        </button>
      </div>
    </motion.div>
  );
};

export default EmailVerificationBanner;
