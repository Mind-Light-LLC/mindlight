// Google OAuth callback handler
// This page is loaded when Google redirects back after consent
// It exchanges the auth code for tokens and closes the popup

import React, { useEffect, useState } from 'react';
import { exchangeGoogleToken, parseGoogleCallback } from '@api/domains/googleWorkspace';
import { resolveGoogleOAuthPostMessageTarget } from '@lib/googleOAuthOrigins';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

const GoogleAuthCallback = () => {
  const [status, setStatus] = useState('processing'); // 'processing' | 'success' | 'error'
  const [message, setMessage] = useState('Connecting your Google account...');

  useEffect(() => {
    const handleCallback = async () => {
      const { code, state, error } = parseGoogleCallback();

      if (error) {
        setStatus('error');
        setMessage(`Google authorization failed: ${error}`);
        return;
      }

      if (!code) {
        setStatus('error');
        setMessage('No authorization code received from Google.');
        return;
      }

      try {
        const result = await exchangeGoogleToken(code, state);
        const bag =
          result && typeof result === 'object'
            ? (result as { email?: unknown; google_email?: unknown })
            : {};
        const googleEmail =
          typeof bag.email === 'string' && bag.email.trim()
            ? bag.email.trim()
            : typeof bag.google_email === 'string' && bag.google_email.trim()
              ? bag.google_email.trim()
              : '';
        setStatus('success');
        setMessage(googleEmail ? `Connected as ${googleEmail}` : 'Connected your Google account');

        // Close popup after short delay and notify parent
        setTimeout(() => {
          if (window.opener) {
            const targetOrigin = resolveGoogleOAuthPostMessageTarget(window.location.origin, state);
            window.opener.postMessage(
              {
                type: 'google-auth-success',
                google_email: googleEmail || undefined,
                email: googleEmail || undefined,
              },
              targetOrigin,
            );
            window.close();
          } else {
            // If not a popup, redirect to the unified dashboard redirector
            // which will correctly route donors to map and admins to dashboard.
            window.location.href = '/dashboard';
          }
        }, 1500);
      } catch (err) {
        setStatus('error');
        setMessage(`Connection failed: ${err.message}`);
      }
    };

    handleCallback();
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: '#fafafa',
        fontFamily: '"Inter", "Manrope", sans-serif',
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: '16px',
          padding: '3rem',
          boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
          textAlign: 'center',
          maxWidth: '400px',
          width: '100%',
        }}
      >
        {status === 'processing' && (
          <>
            <Loader2 size={48} color="#0F9D58" style={{ animation: 'spin 1s linear infinite' }} />
            <p style={{ marginTop: '1.5rem', fontWeight: '600', color: '#333' }}>{message}</p>
          </>
        )}
        {status === 'success' && (
          <>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: '#f0fdf4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto',
              }}
            >
              <CheckCircle2 size={36} color="#22c55e" />
            </div>
            <h3 style={{ marginTop: '1rem', fontWeight: '700', color: '#1a1a1a' }}>Connected!</h3>
            <p style={{ color: '#666', fontSize: '0.9rem' }}>{message}</p>
            <p style={{ color: '#888', fontSize: '0.75rem' }}>
              This window will close automatically...
            </p>
          </>
        )}
        {status === 'error' && (
          <>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: '#fef2f2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto',
              }}
            >
              <AlertCircle size={36} color="#ef4444" />
            </div>
            <h3 style={{ marginTop: '1rem', fontWeight: '700', color: '#1a1a1a' }}>
              Connection Failed
            </h3>
            <p style={{ color: '#666', fontSize: '0.9rem' }}>{message}</p>
            <button
              onClick={() => window.close()}
              style={{
                marginTop: '1rem',
                padding: '0.6rem 1.5rem',
                background: '#1a1a1a',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              Close
            </button>
          </>
        )}
        <style>{`
          @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        `}</style>
      </div>
    </div>
  );
};

export default GoogleAuthCallback;
