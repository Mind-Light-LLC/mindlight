import React, { useCallback, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { SMS_PROGRAM_NUMBER } from '@data/legal/smsProgram';
import { PhoneVerifyDialog } from './PhoneVerifyDialog';
import { VERIFICATION_ACCENT, VERIFICATION_INK } from '../theme';

const BUTTON: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  fontSize: '0.85rem',
  fontWeight: 700,
  color: VERIFICATION_INK.onAccent,
  background: VERIFICATION_ACCENT,
  border: 'none',
  borderRadius: '10px',
  padding: '0.5rem 1rem',
  cursor: 'pointer',
};

const BODY: React.CSSProperties = {
  margin: 0,
  fontSize: '0.85rem',
  lineHeight: 1.55,
  color: VERIFICATION_INK.body,
  maxWidth: '60ch',
};

function readString(record: unknown, key: string): string | null {
  if (!record || typeof record !== 'object') return null;
  const value = (record as Record<string, unknown>)[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * "Text Phil from your phone", the one entry point a staff member needs.
 *
 * Phil already answers texts from a verified phone (`sms-gateway` hands the
 * message to `phil-v3`, which links `profiles.phone` with `phone_verified_at`
 * to a seat), but the only place to verify a phone was the Verification tab,
 * framed as an identity step. Nobody looking for "can I text Phil" would find
 * it there. This card reuses the same `PhoneVerifyDialog` and the same
 * `verify-phone` flow; it is a second door to one flow, not a second flow.
 *
 * The shared number is shown only once the phone is verified, because before
 * that a text from this person would get the "number not recognised" reply.
 * The copy names START because it is the published opt-in keyword (/sms) and
 * the opt-in that lets alerts reach this phone. It never says YES, which is a
 * carrier consent keyword, and it never suggests approving anything by text.
 */
export function TextPhilCard(): JSX.Element {
  const { user } = useAuth();
  const { profile, fetchProfile } = useProfile();
  const [open, setOpen] = useState(false);

  const verified = Boolean(readString(profile, 'phone_verified_at'));
  const phone = readString(profile, 'phone');
  const userId = readString(user, 'id');

  const handleVerified = useCallback(() => {
    if (userId) void fetchProfile(userId);
  }, [fetchProfile, userId]);

  return (
    <div
      data-testid="text-phil-card"
      style={{
        display: 'flex',
        gap: '0.9rem',
        alignItems: 'flex-start',
        padding: '1.25rem 1.5rem',
      }}
    >
      <MessageSquareText
        size={20}
        aria-hidden
        style={{ color: VERIFICATION_INK.accent, flexShrink: 0, marginTop: '0.1rem' }}
      />
      <div style={{ display: 'grid', gap: '0.6rem', minWidth: 0 }}>
        {verified ? (
          <>
            <p style={BODY}>
              Your phone{phone ? ` (${phone})` : ''} is verified. Text{' '}
              <strong style={{ color: VERIFICATION_INK.strong }}>
                {SMS_PROGRAM_NUMBER || 'the Mind Light number'}
              </strong>{' '}
              from it and Phil will answer from your workspace records.
            </p>
            <p style={BODY}>
              Text START to that number once to also get workspace alerts on this phone. When Phil
              prepares something that needs your approval, the text names it and links to your
              workspace, where you approve it. Text STOP at any time to stop all texts.
            </p>
          </>
        ) : (
          <>
            <p style={BODY}>
              Verify your mobile number and you can text Phil questions about your workspace. We
              will text you a one-time code, and after that we show you the number to text.
            </p>
            <div>
              <button
                type="button"
                style={BUTTON}
                onClick={() => setOpen(true)}
                data-testid="text-phil-verify"
              >
                Verify your phone
              </button>
            </div>
          </>
        )}
      </div>
      <PhoneVerifyDialog
        isOpen={open}
        onClose={() => setOpen(false)}
        initialPhone={phone}
        onVerified={handleVerified}
      />
    </div>
  );
}
