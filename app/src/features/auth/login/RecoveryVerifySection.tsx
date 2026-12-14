import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { getEmailOtpDigitLength } from '@/lib/auth/emailOtpLength';

const RESEND_COOLDOWN_SEC = 60;

const RecoveryVerifySection = ({
  recoveryInput,
  otpDigitLength: otpDigitLengthProp,
  otpCode,
  setOtpCode,
  otpRefs,
  handleOtpChange,
  handleOtpKeyDown,
  handleVerifyRecovery,
  setLoginStage,
  verificationTitle,
  onUseDifferentEmail,
  onResendCode,
}: {
  recoveryInput: string;
  otpDigitLength?: number;
  otpCode: string[];
  setOtpCode: (v: string[]) => void;
  otpRefs: React.MutableRefObject<HTMLInputElement[]>;
  handleOtpChange: (index: number, value: string) => void;
  handleOtpKeyDown: (index: number, e: React.KeyboardEvent) => void;
  /** Resolve on success; throw Error with user-facing message if Supabase rejects the code. */
  handleVerifyRecovery: (code: string) => Promise<void>;
  setLoginStage: (stage: string) => void;
  verificationTitle?: string;
  onUseDifferentEmail?: () => void;
  /** Resend email OTP (e.g. signInWithOtp). Cooldown starts after success. */
  onResendCode?: () => Promise<void>;
}) => {
  const [status, setStatus] = useState('idle'); // 'idle', 'verifying', 'success', 'error'
  const [localError, setLocalError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendBusy, setResendBusy] = useState(false);

  const otpDigitLength = useMemo(() => {
    const p = otpDigitLengthProp;
    if (typeof p === 'number' && Number.isFinite(p) && p >= 6 && p <= 12) {
      return p;
    }
    return getEmailOtpDigitLength();
  }, [otpDigitLengthProp]);

  // Auto-verify when full email OTP is entered; Supabase validates the same code emailed via your hook → Resend
  useEffect(() => {
    const code = otpCode.join('');
    if (code.length !== otpDigitLength || status !== 'idle') return;

    const verify = async () => {
      setStatus('verifying');
      setLocalError('');
      const cleared = () => Array.from({ length: otpDigitLength }, () => '');
      try {
        await handleVerifyRecovery(code);
        setStatus('success');
      } catch (err) {
        setStatus('error');
        const msg =
          err instanceof Error ? err.message : 'That code is not valid or has expired. Try again.';
        setLocalError(msg);
        try {
          window.dispatchEvent(
            new CustomEvent('show-toast', { detail: { message: msg, type: 'error' } }),
          );
        } catch {
          /* no toast host */
        }
        setTimeout(() => {
          setStatus('idle');
          setOtpCode(cleared());
          otpRefs.current[0]?.focus();
        }, 4000);
      }
    };
    void verify();
  }, [otpCode, status, handleVerifyRecovery, setOtpCode, otpRefs, otpDigitLength]);

  const applyDigitsFromString = useCallback(
    (raw: string) => {
      const digits = raw.replace(/\D/g, '').slice(0, otpDigitLength);
      if (!digits) return;
      const next = Array.from({ length: otpDigitLength }, (_, i) => digits[i] ?? '');
      setOtpCode(next);
      requestAnimationFrame(() => {
        const idx = Math.min(Math.max(0, digits.length - 1), otpDigitLength - 1);
        otpRefs.current[idx]?.focus();
      });
    },
    [otpDigitLength, setOtpCode, otpRefs],
  );

  const onOtpPaste = useCallback(
    (e: React.ClipboardEvent) => {
      e.preventDefault();
      applyDigitsFromString(e.clipboardData.getData('text/plain'));
    },
    [applyDigitsFromString],
  );

  const onDigitChange = useCallback(
    (index: number, value: string) => {
      const cleaned = value.replace(/\D/g, '');
      if (cleaned.length > 1) {
        applyDigitsFromString(cleaned);
        return;
      }
      handleOtpChange(index, cleaned);
    },
    [applyDigitsFromString, handleOtpChange],
  );

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const id = window.setInterval(() => {
      setResendCooldown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const handleResendClick = async () => {
    if (!onResendCode || resendBusy || resendCooldown > 0) return;
    setResendBusy(true);
    try {
      await onResendCode();
      setResendCooldown(RESEND_COOLDOWN_SEC);
      try {
        window.dispatchEvent(
          new CustomEvent('show-toast', {
            detail: { message: 'A new code was sent to your email.', type: 'success' },
          }),
        );
      } catch {
        /* no toast host */
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not resend the code. Try again in a moment.';
      try {
        window.dispatchEvent(
          new CustomEvent('show-toast', { detail: { message: msg, type: 'error' } }),
        );
      } catch {
        /* no toast host */
      }
    } finally {
      setResendBusy(false);
    }
  };

  const getBorderColor = (index, digit) => {
    if (status === 'success') return '#059669'; // Premium Green
    if (status === 'error') return '#E11D48'; // Premium Red
    if (status === 'verifying') return '#D4AF37'; // Gold
    return digit ? '#111' : '#e5e5e5'; // Active vs Inactive
  };

  const getBoxShadow = () => {
    if (status === 'success') return '0 0 16px rgba(5, 150, 105, 0.2)';
    if (status === 'error') return '0 0 16px rgba(225, 29, 72, 0.2)';
    if (status === 'verifying') return '0 0 16px rgba(212, 175, 55, 0.2)';
    return 'none';
  };

  return (
    <motion.div
      key="forgot_verify"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      style={{ textAlign: 'center' }}
    >
      <div style={{ marginBottom: '1.25rem' }}>
        <h2
          style={{
            fontSize: '1.4rem',
            fontWeight: '800',
            color: '#111',
            letterSpacing: '-0.03em',
            marginBottom: '0.5rem',
          }}
        >
          {verificationTitle ?? 'Identity Verification'}
        </h2>
        <p
          style={{
            fontSize: '14px',
            color: '#666',
            maxWidth: '85%',
            margin: '0 auto',
            lineHeight: '1.5',
          }}
        >
          Enter the {String(otpDigitLength)}-digit code sent to
          <br />
          <strong style={{ color: '#111' }}>{recoveryInput}</strong>
        </p>
      </div>

      {status === 'error' && localError && (
        <div
          role="alert"
          aria-live="assertive"
          style={{
            marginBottom: '1rem',
            padding: '12px 14px',
            borderRadius: '12px',
            background: 'rgba(225, 29, 72, 0.1)',
            border: '1px solid rgba(225, 29, 72, 0.35)',
            color: '#9f1239',
            fontSize: '14px',
            fontWeight: 700,
            lineHeight: 1.45,
            textAlign: 'left',
            maxWidth: '100%',
          }}
        >
          {localError}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: otpDigitLength > 6 ? '6px' : '8px',
          justifyContent: 'center',
          marginBottom: '1rem',
          maxWidth: '100%',
        }}
      >
        {otpCode.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              otpRefs.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={1}
            value={digit}
            disabled={status === 'verifying' || status === 'success'}
            onChange={(e) => onDigitChange(i, e.target.value)}
            onPaste={onOtpPaste}
            onKeyDown={(e) => handleOtpKeyDown(i, e)}
            autoFocus={i === 0}
            style={{
              width: otpDigitLength > 6 ? '40px' : '46px',
              height: '56px',
              border: `1.5px solid ${getBorderColor(i, digit)}`,
              borderRadius: '12px',
              textAlign: 'center',
              fontSize: '22px',
              fontWeight: '700',
              fontFamily: 'Inter, sans-serif',
              outline: 'none',
              background: '#fcfcfc',
              color: status === 'error' ? '#E11D48' : status === 'success' ? '#059669' : '#111',
              transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
              boxShadow: getBoxShadow(),
              pointerEvents: status === 'verifying' || status === 'success' ? 'none' : 'auto',
            }}
            onFocus={(e) => {
              if (status === 'idle') {
                e.currentTarget.style.borderColor = '#D4AF37';
                e.currentTarget.style.boxShadow = '0 0 0 4px rgba(212, 175, 55, 0.1)';
                e.currentTarget.style.background = '#fff';
              }
            }}
            onBlur={(e) => {
              if (status === 'idle') {
                e.currentTarget.style.borderColor = getBorderColor(i, digit);
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.background = '#fcfcfc';
              }
            }}
          />
        ))}
      </div>

      {onResendCode && (
        <div style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            onClick={() => void handleResendClick()}
            disabled={
              status === 'verifying' || status === 'success' || resendBusy || resendCooldown > 0
            }
            style={{
              background: 'none',
              border: 'none',
              color: resendCooldown > 0 || resendBusy ? '#aaa' : '#D4AF37',
              fontSize: '13px',
              fontWeight: '700',
              cursor:
                status === 'verifying' || status === 'success' || resendBusy || resendCooldown > 0
                  ? 'default'
                  : 'pointer',
              textDecoration: resendCooldown > 0 || resendBusy ? 'none' : 'underline',
              textUnderlineOffset: '3px',
            }}
          >
            {resendBusy
              ? 'Sending…'
              : resendCooldown > 0
                ? `Resend code (${resendCooldown}s)`
                : 'Resend code'}
          </button>
        </div>
      )}

      <div style={{ minHeight: '28px', marginBottom: '1.5rem' }}>
        {status === 'verifying' && (
          <motion.span
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ fontSize: '13px', color: '#D4AF37', fontWeight: '600' }}
          >
            Verifying code with Mind Light…
          </motion.span>
        )}
        {status === 'success' && (
          <motion.span
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ fontSize: '13px', color: '#059669', fontWeight: '600' }}
          >
            Identity Verified. Establishing connection...
          </motion.span>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          if (onUseDifferentEmail) {
            onUseDifferentEmail();
            return;
          }
          setLoginStage('forgot_password');
        }}
        disabled={status === 'verifying' || status === 'success'}
        style={{
          background: 'none',
          border: 'none',
          color: '#888',
          fontSize: '13px',
          fontWeight: '500',
          cursor: status === 'verifying' || status === 'success' ? 'default' : 'pointer',
          transition: 'color 0.2s',
          opacity: status === 'verifying' || status === 'success' ? 0.5 : 1,
        }}
        onMouseEnter={(e) => {
          if (status === 'idle' || status === 'error') e.currentTarget.style.color = '#111';
        }}
        onMouseLeave={(e) => {
          if (status === 'idle' || status === 'error') e.currentTarget.style.color = '#888';
        }}
      >
        Use a different email
      </button>
    </motion.div>
  );
};

export default RecoveryVerifySection;
