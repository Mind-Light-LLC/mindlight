import React, { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mail, Navigation, Loader2 } from 'lucide-react';
import { api, teamApi } from '@api';
import { useToast } from '@components/ui/Toast';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { accentGlass } from '@styles/accentGlass';
import { colors, radius, shadows, typography } from '@styles/tokens';
import {
  INVITE_BACKDROP_STYLE,
  INVITE_CLOSE_BTN_STYLE,
  INVITE_INPUT_BOX_STYLE,
  INVITE_LABEL_STYLE,
  INVITE_RAW_INPUT_STYLE,
  TEAM_ACCENT,
  VolunteerPhoneInviteFields,
} from './VolunteerPhoneInviteFields';

const describeInviteRefusal = (target: string, error: unknown): string => {
  const reason =
    (error as { message?: unknown; error?: unknown } | null)?.message ??
    (error as { error?: unknown } | null)?.error;
  return typeof reason === 'string' && reason.trim()
    ? `Could not invite ${target}: ${reason.trim()}`
    : `Could not invite ${target}. No invitation was sent.`;
};

export interface VolunteerInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId: string;
  onInviteSent: (invitee: string) => void;
}

const VolunteerInviteModal = ({
  isOpen,
  onClose,
  nonprofitId,
  onInviteSent,
}: VolunteerInviteModalProps): React.ReactElement | null => {
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [shiftNote, setShiftNote] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const cardRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, cardRef, emailRef);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (channel === 'email') {
      if (!email.trim()) return;
      const invitee = email.trim().toLowerCase();
      setLoading(true);
      try {
        const { error } = await teamApi.sendInvitation({
          nonprofit_id: nonprofitId,
          email: invitee,
          role: 'volunteer',
        });
        if (error) {
          toast.error(describeInviteRefusal(invitee, error));
          return;
        }
        toast.success(`Invitation sent to ${invitee}.`);
        onInviteSent(invitee);
        setEmail('');
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanPhone = phone.trim();
    if (!cleanPhone || !consentConfirmed) return;
    setLoading(true);
    try {
      const { data, error } = await api.invoke('phil', {
        action: 'phone-invite-stage',
        nonprofitId,
        phone: cleanPhone,
        firstName: firstName.trim() || 'Volunteer',
        role: 'volunteer',
        shiftNote: shiftNote.trim() || undefined,
        consentConfirmed: true,
        sendNow: true,
      });
      const payload = (data ?? {}) as Record<string, unknown>;
      if (error || payload.ok === false) {
        toast.error(describeInviteRefusal(cleanPhone, error ?? payload));
        return;
      }
      const normalized = typeof payload.phone === 'string' ? payload.phone : cleanPhone;
      const via = payload.channelUsed === 'sms' ? 'SMS' : 'iMessage';
      toast.success(
        payload.status === 'executed'
          ? `Mobile invitation sent to ${normalized} via ${via}.`
          : `Mobile invitation for ${normalized} staged for approver sign-off.`,
      );
      onInviteSent(normalized);
      setPhone('');
      setFirstName('');
      setShiftNote('');
      setConsentConfirmed(false);
    } finally {
      setLoading(false);
    }
  };

  const submitDisabled =
    loading || (channel === 'email' ? !email.trim() : !phone.trim() || !consentConfirmed);
  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    flex: 1,
    padding: '0.55rem 0.75rem',
    borderRadius: radius.md,
    border: `1px solid ${colors.overlay10}`,
    background: active ? TEAM_ACCENT : colors.overlay3,
    color: active ? colors.white : colors.textSecondary,
    fontSize: '0.8rem',
    fontWeight: 700,
    cursor: 'pointer',
  });

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <div style={{ position: 'fixed', ...INVITE_BACKDROP_STYLE, zIndex: resolvedZIndex }}>
          <motion.div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            style={{
              ...accentGlass(TEAM_ACCENT, 'overlay'),
              width: '90%',
              maxWidth: '440px',
              borderRadius: radius['4xl'],
              padding: '2rem',
              boxShadow: shadows['3xl'],
              position: 'relative',
              outline: 'none',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              style={INVITE_CLOSE_BTN_STYLE}
            >
              <X size={16} />
            </button>

            <h2
              id={titleId}
              style={{
                fontFamily: typography.serif,
                fontSize: '1.4rem',
                fontWeight: 800,
                margin: '0 0 0.5rem 0',
                color: colors.textPrimary,
              }}
            >
              Invite Volunteer
            </h2>
            <p
              style={{
                fontSize: '0.85rem',
                color: colors.textSecondary,
                marginBottom: '1rem',
                lineHeight: '1.5',
              }}
            >
              {channel === 'email'
                ? 'Emails an invitation to join as a volunteer. Once they accept, choose what they can see from the Staffing directory.'
                : 'Sends a Mind Light Rich Card invitation over iMessage (with SMS fallback and STOP opt-out).'}
            </p>

            <div
              role="group"
              aria-label="Invitation delivery method"
              style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}
            >
              <button
                type="button"
                aria-pressed={channel === 'email'}
                onClick={() => setChannel('email')}
                style={tabBtnStyle(channel === 'email')}
              >
                Email
              </button>
              <button
                type="button"
                aria-pressed={channel === 'phone'}
                onClick={() => setChannel('phone')}
                style={tabBtnStyle(channel === 'phone')}
              >
                Text / iMessage
              </button>
            </div>

            <form
              onSubmit={handleInvite}
              style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}
            >
              {channel === 'email' ? (
                <div>
                  <label style={INVITE_LABEL_STYLE}>Volunteer Email</label>
                  <div style={INVITE_INPUT_BOX_STYLE}>
                    <Mail size={16} color={colors.textMuted} />
                    <input
                      ref={emailRef}
                      type="email"
                      placeholder="volunteer@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      aria-label="Volunteer Email"
                      style={INVITE_RAW_INPUT_STYLE}
                    />
                  </div>
                </div>
              ) : (
                <VolunteerPhoneInviteFields
                  firstName={firstName}
                  phone={phone}
                  shiftNote={shiftNote}
                  consentConfirmed={consentConfirmed}
                  onChangeFirstName={setFirstName}
                  onChangePhone={setPhone}
                  onChangeShiftNote={setShiftNote}
                  onChangeConsent={setConsentConfirmed}
                />
              )}

              <button
                type="submit"
                disabled={submitDisabled}
                style={{
                  width: '100%',
                  padding: '0.85rem',
                  background: `linear-gradient(135deg, ${TEAM_ACCENT} 0%, ${colors.purpleDark} 100%)`,
                  border: 'none',
                  borderRadius: radius.lg,
                  color: colors.white,
                  fontSize: '0.9rem',
                  fontWeight: 800,
                  cursor: submitDisabled ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  marginTop: '0.25rem',
                  opacity: submitDisabled ? 0.7 : 1,
                }}
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Navigation size={18} />
                )}
                {loading ? 'Sending...' : 'Send Invitation'}
              </button>
            </form>
          </motion.div>
        </div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default VolunteerInviteModal;
