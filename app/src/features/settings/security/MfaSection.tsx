import React, { useEffect, useRef } from 'react';
import { Lock, Loader2 } from 'lucide-react';
import { MfaTotpQrDisplay } from '../components/MfaTotpQrDisplay';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';
import { useMfaEnrollment } from './useMfaEnrollment';

const OTP_LENGTH = 6;

export type MfaSectionProps = {
  /** Scroll to and ring this section when opened from a Phil suggestion. */
  highlight?: boolean;
};

export const MfaSection: React.FC<MfaSectionProps> = ({ highlight = false }) => {
  const mfa = useMfaEnrollment();
  const ref = useRef<HTMLDivElement>(null);
  const active = mfa.step === 'active';

  useEffect(() => {
    if (highlight && !active && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlight, active]);

  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) {
      const pasted = value.replace(/\D/g, '').slice(0, OTP_LENGTH);
      mfa.setVerifyCode(pasted);
      const focusIndex = pasted.length === OTP_LENGTH ? OTP_LENGTH - 1 : pasted.length;
      document.getElementById(`otp-${focusIndex}`)?.focus();
      return;
    }
    const char = value.replace(/\D/g, '');
    const next = mfa.verifyCode.split('');
    if (char) {
      next[index] = char;
      mfa.setVerifyCode(next.join(''));
      if (index < OTP_LENGTH - 1) document.getElementById(`otp-${index + 1}`)?.focus();
    } else {
      next[index] = '';
      mfa.setVerifyCode(next.join(''));
    }
  };

  const ring: React.CSSProperties =
    highlight && !active ? { boxShadow: `0 0 0 2px ${T.gold}` } : {};

  return (
    <SettingsSection
      title="Two-factor authentication"
      description="Require a second factor before Phil acts on donors, finances, or other sensitive data."
    >
      <div
        ref={ref}
        style={{
          padding: '1.1rem 1.25rem',
          borderRadius: 14,
          transition: 'box-shadow 200ms ease',
          ...ring,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1.5rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center', minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: T.goldSoft,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Lock size={18} style={{ color: T.gold }} aria-hidden />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: '0.92rem', color: T.ink }}>
                Authenticator app
              </div>
              <div style={{ fontSize: '0.8rem', color: T.muted, marginTop: 2 }}>
                {active
                  ? 'Two-factor authentication is on.'
                  : 'Use an app like 1Password or Google Authenticator.'}
              </div>
            </div>
          </div>
          {mfa.step !== 'setup' && (
            <SettingsCtaButton
              type="button"
              variant={active ? 'destructive' : 'primary'}
              size="compact"
              onClick={active ? mfa.disable : mfa.enable}
              disabled={mfa.loading}
              icon={
                mfa.loading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : undefined
              }
            >
              {active ? 'Turn off' : 'Turn on 2FA'}
            </SettingsCtaButton>
          )}
        </div>

        {mfa.step === 'setup' && (
          <div style={{ marginTop: '1.25rem', maxWidth: 320 }}>
            <div
              style={{ fontSize: '0.8rem', fontWeight: 600, color: T.ink, marginBottom: '0.75rem' }}
            >
              Scan with your authenticator app
            </div>
            <MfaTotpQrDisplay qrCodeData={mfa.qrCodeData} />
            {mfa.secretData && (
              <div style={{ margin: '0.75rem 0 1rem' }}>
                <p style={{ fontSize: '0.72rem', color: T.muted, marginBottom: '0.3rem' }}>
                  Or enter this code manually:
                </p>
                <code
                  style={{
                    background: T.surface,
                    padding: '0.4rem 0.6rem',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    wordBreak: 'break-all',
                    display: 'block',
                    color: T.ink,
                  }}
                >
                  {mfa.secretData}
                </code>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginBottom: '1rem' }}>
              {Array.from({ length: OTP_LENGTH }).map((_, i) => (
                <input
                  key={i}
                  id={`otp-${i}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={OTP_LENGTH}
                  aria-label={`Verification digit ${i + 1}`}
                  value={mfa.verifyCode[i] || ''}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !mfa.verifyCode[i] && i > 0) {
                      document.getElementById(`otp-${i - 1}`)?.focus();
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  style={{
                    width: 38,
                    height: 44,
                    textAlign: 'center',
                    fontSize: '1.15rem',
                    fontWeight: 600,
                    border: `1px solid ${T.borderStrong}`,
                    borderRadius: 8,
                    outline: 'none',
                    color: T.ink,
                    background: T.card,
                  }}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <SettingsCtaButton
                type="button"
                variant="secondary"
                size="compact"
                style={{ flex: 1 }}
                onClick={mfa.cancelSetup}
              >
                Cancel
              </SettingsCtaButton>
              <SettingsCtaButton
                type="button"
                variant="primary"
                size="compact"
                style={{ flex: 1 }}
                onClick={mfa.verify}
                disabled={mfa.loading || mfa.verifyCode.length < OTP_LENGTH}
                icon={
                  mfa.loading ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden />
                  ) : undefined
                }
              >
                Verify
              </SettingsCtaButton>
            </div>
          </div>
        )}
      </div>
    </SettingsSection>
  );
};
