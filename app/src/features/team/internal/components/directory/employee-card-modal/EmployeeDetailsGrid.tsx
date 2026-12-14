import { Mail, Phone, Calendar, Network, MapPin } from 'lucide-react';
import { formatDate } from './constants';

export const EmployeeDetailsGrid = ({ member }) => (
  <>
    {/* Bio / About */}
    {member.profiles?.bio && (
      <div style={{ marginBottom: '2rem' }}>
        <p
          style={{
            margin: 0,
            fontSize: '0.95rem',
            lineHeight: 1.6,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          {`"${member.profiles.bio}"`}
        </p>
      </div>
    )}

    {/* Details Grid */}
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        background: 'var(--ml-color-bg-surface, #fafafa)',
        padding: '1.25rem',
        borderRadius: '16px',
        border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.04))',
      }}
    >
      {/* Dynamic Job Context Elements */}
      {member.department && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'var(--ml-color-surface-card, #fff)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ml-color-text-muted, #888)',
              border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.05))',
              flexShrink: 0,
            }}
          >
            <Network size={14} />
          </div>
          <div>
            <div
              style={{
                fontSize: '0.65rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Department
            </div>
            <div
              style={{
                fontSize: '0.9rem',
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                fontWeight: '500',
              }}
            >
              {member.department}
            </div>
          </div>
        </div>
      )}

      {member.profiles?.location && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'var(--ml-color-surface-card, #fff)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ml-color-text-muted, #888)',
              border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.05))',
              flexShrink: 0,
            }}
          >
            <MapPin size={14} />
          </div>
          <div>
            <div
              style={{
                fontSize: '0.65rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Location
            </div>
            <div
              style={{
                fontSize: '0.9rem',
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                fontWeight: '500',
              }}
            >
              {member.profiles.location}
            </div>
          </div>
        </div>
      )}

      {/* Core Information */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '8px',
            background: 'var(--ml-color-surface-card, #fff)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--ml-color-text-muted, #888)',
            border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.05))',
            flexShrink: 0,
          }}
        >
          <Calendar size={14} />
        </div>
        <div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Joined
          </div>
          <div
            style={{
              fontSize: '0.9rem',
              color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
              fontWeight: '500',
            }}
          >
            {formatDate(member.joined_at)}
          </div>
        </div>
      </div>

      {(member.profiles?.email || member.email) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'var(--ml-color-surface-card, #fff)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ml-color-text-muted, #888)',
              border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.05))',
              flexShrink: 0,
            }}
          >
            <Mail size={14} />
          </div>
          <div style={{ overflow: 'hidden' }}>
            <div
              style={{
                fontSize: '0.65rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Email
            </div>
            <div
              style={{
                fontSize: '0.9rem',
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                fontWeight: '500',
                wordBreak: 'break-all',
              }}
            >
              {member.profiles?.email || member.email}
            </div>
          </div>
        </div>
      )}

      {(member.phone || member.profiles?.phone) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: 'var(--ml-color-surface-card, #fff)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ml-color-text-muted, #888)',
              border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.05))',
              flexShrink: 0,
            }}
          >
            <Phone size={14} />
          </div>
          <div>
            <div
              style={{
                fontSize: '0.65rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Phone
            </div>
            <div
              style={{
                fontSize: '0.9rem',
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                fontWeight: '500',
              }}
            >
              {member.phone || member.profiles?.phone}
            </div>
          </div>
        </div>
      )}
    </div>
  </>
);
