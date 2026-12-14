import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import styles from './textPhilPhoneSection.module.css';

export interface TextPhilPhoneSectionProps {
  onSwitchToEmail: () => void;
}

const CODE_LEN = 6;
type Phase = 'entry' | 'sending' | 'verify' | 'verifying' | 'connected';

function formatUsPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function LoadingStatusView({ phase, phone }: { phase: 'sending' | 'verifying'; phone: string }) {
  const title =
    phase === 'sending'
      ? `Sending verification code to ${phone}...`
      : 'Verifying & opening your Phil thread...';
  const sub =
    phase === 'sending'
      ? 'Check your Messages in a moment for your 6-digit code.'
      : 'Phil is sending your welcome text on iMessage now.';

  return (
    <motion.div
      key={`text-phil-${phase}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      className={styles.statusCard}
      data-testid="text-phil-loading"
    >
      <motion.div
        animate={{ scale: [1, 1.18, 1], opacity: [0.65, 1, 0.65] }}
        transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        className={styles.loadingOrb}
        aria-hidden="true"
      />
      <div className={styles.statusTitle}>{title}</div>
      <p className={styles.statusSub}>{sub}</p>
    </motion.div>
  );
}

export function TextPhilPhoneSection({ onSwitchToEmail }: TextPhilPhoneSectionProps): JSX.Element {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState<string[]>(() => Array.from({ length: CODE_LEN }, () => ''));
  const [phase, setPhase] = useState<Phase>('entry');
  const [validationError, setValidationError] = useState('');
  const codeRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (phase === 'sending') {
      const timer = window.setTimeout(() => {
        setCode(Array.from({ length: CODE_LEN }, () => ''));
        setPhase('verify');
      }, 900);
      return () => window.clearTimeout(timer);
    }
    if (phase === 'verifying') {
      const timer = window.setTimeout(() => setPhase('connected'), 950);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [phase]);

  useEffect(() => {
    if (phase === 'verify') codeRefs.current[0]?.focus();
  }, [phase]);

  const handlePhoneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.replace(/\D/g, '').length < 10) {
      setValidationError('Enter a 10-digit mobile number so we can text your code.');
      return;
    }
    setValidationError('');
    setPhase('sending');
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      setCode((prev) => prev.map((v, i) => (i === index ? '' : v)));
      return;
    }
    if (cleaned.length > 1) {
      setCode(Array.from({ length: CODE_LEN }, (_, idx) => cleaned[idx] ?? ''));
      codeRefs.current[Math.min(cleaned.length, CODE_LEN - 1)]?.focus();
      setValidationError('');
      return;
    }
    setCode((prev) => prev.map((v, i) => (i === index ? cleaned : v)));
    setValidationError('');
    if (index < CODE_LEN - 1) codeRefs.current[index + 1]?.focus();
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.join('').length < CODE_LEN) {
      setValidationError('Enter all 6 digits from your text message.');
      return;
    }
    setValidationError('');
    setPhase('verifying');
  };

  if (phase === 'sending' || phase === 'verifying') {
    return <LoadingStatusView phase={phase} phone={phone} />;
  }

  if (phase === 'verify') {
    return (
      <motion.div
        key="text-phil-verify"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        data-testid="text-phil-verify-step"
      >
        <form onSubmit={handleVerifySubmit}>
          <div className={styles.fieldGroup}>
            <div className={styles.otpTitle}>Enter the 6-digit code texted to {phone}</div>
            <p className={styles.otpSub}>
              Once verified, Phil will immediately send your welcome iMessage.
            </p>
            <div className={styles.otpGrid}>
              {code.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    codeRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  aria-label={`Verification digit ${idx + 1}`}
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  className={styles.otpBox}
                />
              ))}
            </div>
            {validationError ? (
              <p role="alert" className={styles.errorText}>
                {validationError}
              </p>
            ) : null}
          </div>

          <button type="submit" className={`ml-auth-glass-cta ${styles.submitBtn}`}>
            <span>Verify &amp; text Phil</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </form>

        <div className={styles.splitLinks}>
          <button type="button" onClick={() => setPhase('sending')} className={styles.goldLinkBtn}>
            Resend code
          </button>
          <button
            type="button"
            onClick={() => {
              setValidationError('');
              setPhase('entry');
            }}
            className={styles.mutedLinkBtn}
          >
            Change number
          </button>
        </div>
      </motion.div>
    );
  }

  if (phase === 'connected') {
    return (
      <motion.div
        key="text-phil-connected"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        className={styles.connectedCard}
        data-testid="text-phil-sent"
      >
        <div className={styles.connectedHeader}>
          <CheckCircle2 size={18} aria-hidden="true" />
          <span className={styles.connectedTitle}>Verified · Phil just texted {phone}</span>
        </div>
        <p className={styles.statusSub}>
          Open Messages on your iPhone to reply to Phil, RSVP to events, get your Apple Wallet pass,
          or ask about your organization.
        </p>
        <div className={styles.connectedActions}>
          <button type="button" onClick={() => setPhase('entry')} className={styles.goldLinkBtn}>
            Use a different number
          </button>
          <button type="button" onClick={onSwitchToEmail} className={styles.darkLinkBtn}>
            Open web workspace
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      key="text-phil-entry"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
    >
      <form onSubmit={handlePhoneSubmit}>
        <div className={styles.fieldGroup}>
          <label htmlFor="ml_phil_phone_input" className={styles.fieldLabel}>
            Mobile phone number
          </label>
          <div className={styles.phoneWrap}>
            <span className={styles.phonePrefix}>+1</span>
            <input
              type="tel"
              inputMode="tel"
              id="ml_phil_phone_input"
              name="ml_phil_phone_input"
              autoComplete="tel"
              value={phone}
              onChange={(e) => {
                setPhone(formatUsPhone(e.target.value));
                if (validationError) setValidationError('');
              }}
              placeholder="(555) 234-5678"
              required
              className={styles.phoneInput}
            />
          </div>
          {validationError ? (
            <p role="alert" className={styles.errorText}>
              {validationError}
            </p>
          ) : (
            <p className={styles.hintText}>
              We&apos;ll text a 6-digit verification code, then Phil will start your iMessage
              thread.
            </p>
          )}
        </div>

        <button type="submit" className={`ml-auth-glass-cta ${styles.submitBtn}`}>
          <span>Text Phil</span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </form>

      <div className={styles.switchFooter}>
        <button type="button" onClick={onSwitchToEmail} className={styles.switchBtn}>
          Prefer the web workspace?{' '}
          <span className={styles.switchBtnStrong}>Sign in with email or Google</span>
        </button>
      </div>
    </motion.div>
  );
}
