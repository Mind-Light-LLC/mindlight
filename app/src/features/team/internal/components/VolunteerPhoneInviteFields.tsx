import React from 'react';
import { Smartphone } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import { colors, radius } from '@styles/tokens';

export const TEAM_ACCENT = 'var(--team-accent, #6366f1)';

export const INVITE_BACKDROP_STYLE: React.CSSProperties = {
  top: 0,
  left: 0,
  width: '100vw',
  height: '100vh',
  background: colors.overlay50,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backdropFilter: 'blur(4px)',
};

export const INVITE_CLOSE_BTN_STYLE: React.CSSProperties = {
  position: 'absolute',
  top: '1.5rem',
  right: '1.5rem',
  background: colors.overlay5,
  border: 'none',
  width: '32px',
  height: '32px',
  borderRadius: radius.full,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  color: colors.textSecondary,
};

export const INVITE_INPUT_BOX_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  padding: '0.75rem 1rem',
  border: `2px solid ${colors.overlay6}`,
  borderRadius: radius.lg,
  background: colors.overlay3,
};

export const INVITE_RAW_INPUT_STYLE: React.CSSProperties = {
  flex: 1,
  border: 'none',
  background: 'transparent',
  outline: 'none',
  fontSize: '0.9rem',
  color: colors.textPrimary,
};

export const INVITE_LABEL_STYLE: React.CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 700,
  color: colors.textTertiary,
  marginBottom: '0.45rem',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
};

const INPUT_BOX_STYLE = INVITE_INPUT_BOX_STYLE;
const RAW_INPUT_STYLE = INVITE_RAW_INPUT_STYLE;
const LABEL_STYLE = INVITE_LABEL_STYLE;

export interface VolunteerPhoneInviteFieldsProps {
  readonly firstName: string;
  readonly phone: string;
  readonly shiftNote: string;
  readonly consentConfirmed: boolean;
  readonly onChangeFirstName: (next: string) => void;
  readonly onChangePhone: (next: string) => void;
  readonly onChangeShiftNote: (next: string) => void;
  readonly onChangeConsent: (next: boolean) => void;
}

export function VolunteerPhoneInviteFields(
  props: VolunteerPhoneInviteFieldsProps,
): React.ReactElement {
  return (
    <>
      <div>
        <label style={LABEL_STYLE}>First Name</label>
        <div style={INPUT_BOX_STYLE}>
          <input
            type="text"
            placeholder="Alex"
            value={props.firstName}
            onChange={(e) => props.onChangeFirstName(e.target.value)}
            aria-label="Volunteer First Name"
            style={RAW_INPUT_STYLE}
          />
        </div>
      </div>
      <div>
        <label style={LABEL_STYLE}>Mobile Number</label>
        <div style={INPUT_BOX_STYLE}>
          <Smartphone size={16} color={colors.textMuted} />
          <input
            type="tel"
            placeholder="+1 (510) 555-0199"
            value={props.phone}
            onChange={(e) => props.onChangePhone(e.target.value)}
            required
            aria-label="Volunteer Mobile Number"
            style={RAW_INPUT_STYLE}
          />
        </div>
      </div>
      <div>
        <label style={LABEL_STYLE}>Shift or Role Note (Optional)</label>
        <div style={INPUT_BOX_STYLE}>
          <input
            type="text"
            placeholder="Saturday pantry shift"
            value={props.shiftNote}
            onChange={(e) => props.onChangeShiftNote(e.target.value)}
            aria-label="Shift or Role Note"
            style={RAW_INPUT_STYLE}
          />
        </div>
      </div>
      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.6rem',
          fontSize: '0.8rem',
          lineHeight: 1.45,
          color: colors.textSecondary,
          cursor: 'pointer',
        }}
      >
        <Checkbox
          aria-label="Organization has permission to text this recipient"
          checked={props.consentConfirmed}
          onChange={(e) => props.onChangeConsent(e.target.checked)}
        />
        <span>
          Our organization has permission from this person to send a Mind Light invitation text
          (includes STOP opt-out).
        </span>
      </label>
    </>
  );
}
