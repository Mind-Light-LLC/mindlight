import { Mail, Copy, Phone as PhoneIcon, MapPin } from 'lucide-react';
import { DONORS_ACCENT, DONORS_ACCENT_SOFT_BG } from '../../../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../../../donorWorkspaceTokens';

interface ContactDetailsProps {
  selectedDonor: any;
}

const ContactDetails = ({ selectedDonor }: ContactDetailsProps) => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        marginBottom: '1.5rem',
      }}
    >
      {/* Email */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '10px',
            background: DONORS_ACCENT_SOFT_BG,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Mail size={16} color={DONORS_ACCENT} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Email
          </div>
          {selectedDonor.email ? (
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(selectedDonor.email)}
              style={{
                width: '100%',
                padding: 0,
                border: 'none',
                background: 'transparent',
                fontSize: '0.88rem',
                fontWeight: '600',
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                textAlign: 'left',
              }}
              title="Click to copy"
            >
              {selectedDonor.email}
              <Copy size={11} color={DONOR_WORKSPACE_TOKENS.faint} />
            </button>
          ) : (
            <div style={{ fontSize: '0.85rem', color: DONOR_WORKSPACE_TOKENS.faint }}>
              Not available
            </div>
          )}
        </div>
      </div>

      {/* Phone */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '10px',
            background: DONORS_ACCENT_SOFT_BG,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <PhoneIcon size={16} color={DONORS_ACCENT} />
        </div>
        <div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Phone
          </div>
          <div
            style={{
              fontSize: '0.88rem',
              fontWeight: '600',
              color: selectedDonor.phone
                ? DONOR_WORKSPACE_TOKENS.ink
                : DONOR_WORKSPACE_TOKENS.faint,
            }}
          >
            {selectedDonor.phone || 'Not available'}
          </div>
        </div>
      </div>

      {/* Address */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '10px',
            background: DONORS_ACCENT_SOFT_BG,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <MapPin size={16} color={DONORS_ACCENT} />
        </div>
        <div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted, #999)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Address
          </div>
          {selectedDonor.addressLine1 || selectedDonor.addressCity || selectedDonor.notes ? (
            <div
              style={{
                fontSize: '0.88rem',
                fontWeight: '600',
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                lineHeight: 1.4,
              }}
            >
              {selectedDonor.addressLine1 && <div>{selectedDonor.addressLine1}</div>}
              <div>
                {[selectedDonor.addressCity, selectedDonor.addressState]
                  .filter(Boolean)
                  .join(', ') || selectedDonor.notes}
                {selectedDonor.addressZip ? ` ${selectedDonor.addressZip}` : ''}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: '0.85rem', color: DONOR_WORKSPACE_TOKENS.faint }}>
              Not available
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ContactDetails;
