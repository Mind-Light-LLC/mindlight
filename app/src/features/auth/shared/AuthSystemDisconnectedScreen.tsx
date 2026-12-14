import React from 'react';

/**
 * Shown when hooks see the default AuthContext (outside AuthProvider or HMR/dual-module edge).
 * Matches the recovery copy used on Login so users get a hard-reload path instead of obscure errors.
 */
export default function AuthSystemDisconnectedScreen() {
  return (
    <div
      style={{
        height: '100dvh',
        width: '100vw',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#080808',
        color: '#f5f0e6',
        fontFamily: '"Manrope", sans-serif',
        padding: '1.5rem',
        textAlign: 'center',
      }}
    >
      <div style={{ maxWidth: '28rem', lineHeight: 1.5 }}>
        <p style={{ fontSize: '1.05rem', marginBottom: '1rem' }}>
          This page loaded without the sign-in system connected. That usually means the browser is
          holding an old script after a deploy.
        </p>
        <p style={{ fontSize: '0.95rem', opacity: 0.9, marginBottom: '1.25rem' }}>
          Try a hard refresh (reload ignoring cache). If it still fails, contact
          support@mindlight.studio.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            padding: '0.65rem 1.25rem',
            borderRadius: '6px',
            border: '1px solid #c9a227',
            background: 'linear-gradient(180deg, #e8c547 0%, #c9a227 100%)',
            color: '#1a1a1a',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Reload page
        </button>
      </div>
    </div>
  );
}
