import React, { useEffect, useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import { verificationSelfApi } from '@api';
import { VERIFICATION_ACCENT, VERIFICATION_ERROR, VERIFICATION_INK } from '../theme';

/**
 * Normalize US 10- or 11-digit phone inputs and E.164 inputs with spaces or
 * punctuation into clean E.164 (`+15555550100`) so mobile users do not have to
 * type `+1` by hand.
 */
export function normalizeE164Phone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return trimmed;
}

export interface PhoneVerifyDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialPhone: string | null;
  /** Called after phone_verified_at is written so the parent can refetch. */
  onVerified: () => void;
}

type Mode = 'enter-phone' | 'enter-code';

const LABEL: React.CSSProperties = {
  display: 'block',
  fontSize: '0.8rem',
  fontWeight: 600,
  color: VERIFICATION_INK.label,
  marginBottom: '0.35rem',
};

const INPUT: React.CSSProperties = {
  width: '100%',
  fontSize: '0.95rem',
  padding: '0.6rem 0.75rem',
  borderRadius: '10px',
  border: `1px solid ${VERIFICATION_INK.faint}`,
  outline: 'none',
  boxSizing: 'border-box',
};

const PRIMARY: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.4rem',
  fontSize: '0.9rem',
  fontWeight: 700,
  // Ink ON the teal fill, so it tracks the accent rather than the ground:
  // white is 5.47:1 on teal-700 and 2.32:1 on the lifted evening arm.
  color: VERIFICATION_INK.onAccent,
  background: VERIFICATION_ACCENT,
  border: 'none',
  borderRadius: '10px',
  padding: '0.55rem 1.1rem',
};

const SECONDARY: React.CSSProperties = {
  fontSize: '0.9rem',
  fontWeight: 600,
  color: VERIFICATION_INK.body,
  background: 'transparent',
  border: `1px solid ${VERIFICATION_INK.faint}`,
  borderRadius: '10px',
  padding: '0.55rem 1.1rem',
  cursor: 'pointer',
};

/**
 * Per-user phone verification via SMS one-time code. Sends a code with Twilio
 * Verify (through the `verify-phone` Edge function) and, on a correct code,
 * writes the current user's `phone_verified_at`. This proves an individual is a
 * real, reachable person; it is not the organization's verification.
 */
export function PhoneVerifyDialog({
  isOpen,
  onClose,
  initialPhone,
  onVerified,
}: PhoneVerifyDialogProps): JSX.Element {
  const [mode, setMode] = useState<Mode>('enter-phone');
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialPhone && !phone.trim()) {
      setPhone(initialPhone);
    }
  }, [isOpen, initialPhone, phone]);

  const reset = () => {
    setMode('enter-phone');
    setCode('');
    setBusy(false);
    setError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const handleSend = async () => {
    const normalized = normalizeE164Phone(phone);
    if (!normalized) {
      setError('Enter a mobile number.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: sendError } = await verificationSelfApi.sendPhoneCode({ phone: normalized });
      if (sendError) throw sendError;
      setPhone(normalized);
      setMode('enter-code');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a code. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheck = async () => {
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError('Enter the code we texted you.');
      return;
    }
    const normalized = normalizeE164Phone(phone);
    setBusy(true);
    setError(null);
    try {
      const { error: checkError } = await verificationSelfApi.checkPhoneCode({
        phone: normalized,
        code: trimmedCode,
      });
      if (checkError) throw checkError;
      onVerified();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That code did not match. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={close} size="sm" aria-label="Verify your phone">
      <Modal.Header
        title="Verify your phone"
        subtitle={
          mode === 'enter-phone'
            ? 'We will text you a one-time code.'
            : `Enter the code we sent to ${phone.trim()}.`
        }
        icon={Smartphone}
        onClose={close}
      />
      <Modal.Body>
        {mode === 'enter-phone' ? (
          <div>
            <label htmlFor="phone-verify-input" style={LABEL}>
              Mobile number
            </label>
            <input
              id="phone-verify-input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+1 555 000 0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              style={INPUT}
            />
          </div>
        ) : (
          <div>
            <label htmlFor="phone-code-input" style={LABEL}>
              Verification code
            </label>
            <input
              id="phone-code-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              style={INPUT}
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={busy}
              style={{
                marginTop: '0.6rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: VERIFICATION_INK.accent,
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Resend code
            </button>
          </div>
        )}
        {error ? (
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.82rem', color: VERIFICATION_ERROR }}>
            {error}
          </p>
        ) : null}
      </Modal.Body>
      <Modal.Footer align="end">
        <button type="button" onClick={close} style={SECONDARY}>
          Cancel
        </button>
        {mode === 'enter-phone' ? (
          <button
            type="button"
            onClick={handleSend}
            disabled={busy}
            style={{ ...PRIMARY, opacity: busy ? 0.7 : 1 }}
          >
            {busy ? <Loader2 size={16} className="spin" aria-hidden /> : null}
            Send code
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCheck}
            disabled={busy}
            style={{ ...PRIMARY, opacity: busy ? 0.7 : 1 }}
            data-testid="phone-code-submit"
          >
            {busy ? <Loader2 size={16} className="spin" aria-hidden /> : null}
            Verify
          </button>
        )}
      </Modal.Footer>
    </Modal>
  );
}
