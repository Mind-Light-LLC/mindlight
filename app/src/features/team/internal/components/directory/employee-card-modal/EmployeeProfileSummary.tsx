import { Shield, Edit } from 'lucide-react';

export const EmployeeProfileSummary = ({
  roleColor,
  member,
  isAdminRole,
  isSelf,
  handleEditProfile,
}) => (
  <>
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        marginTop: '-45px',
        marginBottom: '1.25rem',
      }}
    >
      {/* Avatar */}
      <div
        style={{
          width: '90px',
          height: '90px',
          borderRadius: '50%',
          background: 'var(--ml-color-surface-card, #fff)',
          border: `4px solid #fff`,
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          position: 'relative',
          zIndex: 10,
        }}
      >
        {member.profiles?.avatar_url ? (
          <img
            src={member.profiles.avatar_url}
            alt={member.profiles?.full_name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              background: `${roleColor}15`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span style={{ fontSize: '2.5rem', fontWeight: '800', color: roleColor }}>
              {(member.profiles?.full_name || member.full_name || '?')[0].toUpperCase()}
            </span>
          </div>
        )}
      </div>
    </div>

    {/* Name & Title */}
    <div style={{ marginBottom: '2rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: '1.8rem',
            fontWeight: '900',
            color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
            lineHeight: 1.2,
          }}
        >
          {/* A roster entry has no profile; its name lives on the team row. */}
          {member.profiles?.full_name || member.full_name || 'Unknown User'}
        </h2>
        {member.profiles?.pronouns && (
          <span
            style={{
              fontSize: '0.9rem',
              color: 'var(--ml-color-text-muted, #888)',
              fontWeight: '500',
            }}
          >
            ({member.profiles.pronouns})
          </span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          marginTop: '0.4rem',
          flexWrap: 'wrap',
        }}
      >
        <p
          style={{
            margin: 0,
            color: 'var(--ml-color-text-primary)',
            fontSize: '1.05rem',
            fontWeight: '600',
          }}
        >
          {member.profiles?.job_title || member.job_title || 'Team Member'}
        </p>
        <span style={{ color: '#ccc' }}>•</span>
        <p
          style={{
            margin: 0,
            color: roleColor,
            fontSize: '0.8rem',
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}
        >
          {(member.role || 'staff').replace(/_/g, ' ')}
        </p>
        {isAdminRole && (
          <>
            <span style={{ color: '#ccc' }}>•</span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.15rem 0.5rem',
                borderRadius: '6px',
                background: 'rgba(212, 175, 55, 0.1)',
                color: '#B8860B',
                fontSize: '0.65rem',
                fontWeight: '800',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              <Shield size={10} /> Admin
            </span>
          </>
        )}
      </div>

      {isSelf && (
        <button
          type="button"
          onClick={handleEditProfile}
          aria-label="Open profile settings"
          style={{
            marginTop: '1rem',
            padding: '0.6rem 1rem',
            background: 'var(--ml-color-bg-surface, var(--ml-glass-surface-bg))',
            border: '1px solid var(--ml-color-border-subtle)',
            borderRadius: '20px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            color: 'var(--ml-color-text-primary)',
            fontSize: '0.8rem',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = 'var(--ml-color-border-subtle)';
            e.currentTarget.style.borderColor = '#ccc';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = 'var(--ml-glass-surface-bg)';
            e.currentTarget.style.borderColor = 'var(--ml-color-border-subtle)';
          }}
        >
          <Edit size={14} aria-hidden /> Edit Profile
        </button>
      )}
    </div>
  </>
);
