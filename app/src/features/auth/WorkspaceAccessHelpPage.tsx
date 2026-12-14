import React from 'react';
import { Link } from 'react-router';
import { useAuth } from '@contexts/AuthContext';

const cardStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '480px',
  background: '#ffffff',
  border: '1px solid #e9e5dc',
  borderRadius: '20px',
  padding: 'clamp(1.35rem, 2.6vh, 2rem) clamp(1.25rem, 2vw, 1.75rem)',
  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)',
};

const WorkspaceAccessHelpPage = () => {
  const { user } = useAuth() as { user?: { email?: string | null } | null };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(180deg, #F8F4EA 0%, #F4EEE1 100%)',
        padding: '1.5rem',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div style={cardStyle}>
        <h1
          style={{ margin: '0 0 0.6rem', fontSize: '1.45rem', lineHeight: 1.15, color: '#0B0B0B' }}
        >
          We couldn&apos;t sync your email with a nonprofit
        </h1>
        <p style={{ margin: '0 0 1rem', fontSize: '14px', lineHeight: 1.6, color: '#514c47' }}>
          {user?.email ? (
            <>
              You&apos;re signed in as <strong>{user.email}</strong>, but Mind Light couldn&apos;t
              match that account to an active nonprofit workspace yet.
            </>
          ) : (
            <>Mind Light couldn&apos;t match your account to an active nonprofit workspace yet.</>
          )}
        </p>
        <div
          style={{
            marginBottom: '1rem',
            padding: '12px 14px',
            borderRadius: '12px',
            background: '#faf7ef',
            border: '1px solid rgba(28, 23, 15, 0.08)',
            fontSize: '12px',
            lineHeight: 1.55,
            color: '#3e3e3c',
          }}
        >
          Sorry, we couldn&apos;t sync your email with a nonprofit. Try claiming a dashboard or
          reach out to support for help.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <Link
            to="/create-account?newWorkspace=1"
            style={{
              width: '100%',
              textAlign: 'center',
              padding: '13px',
              background: '#D4AF37',
              borderRadius: '12px',
              color: '#0B0B0B',
              fontWeight: 700,
              fontSize: '14px',
              letterSpacing: '-0.005em',
              textDecoration: 'none',
            }}
          >
            Claim a dashboard
          </Link>
          <a
            href="mailto:support@mindlight.studio?subject=Need%20help%20linking%20my%20nonprofit"
            style={{
              textAlign: 'center',
              color: '#6b7280',
              fontSize: '13px',
              fontWeight: 500,
              textDecoration: 'none',
            }}
          >
            Contact support
          </a>
        </div>
      </div>
    </div>
  );
};

export default WorkspaceAccessHelpPage;
