// HubSpot OAuth callback handler.
// Loaded when HubSpot redirects back after the org grants access. Exchanges the
// auth code for tokens via integration-api (complete-provider-auth), which
// verifies the signed OAuth state and binds the connector to the org, then lands
// the user back where they started.

import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { integrationsApi } from '@api';
import { isSafeInternalPath } from '@lib/auth/postAuthLanding';

type Status = 'processing' | 'success' | 'error';

const parseState = (state: string | null): Record<string, unknown> | null => {
  if (!state) return null;
  try {
    return JSON.parse(state) as Record<string, unknown>;
  } catch {
    return null;
  }
};

export default function HubSpotAuthCallback(): JSX.Element {
  const [status, setStatus] = useState<Status>('processing');
  const [message, setMessage] = useState('Connecting your HubSpot account...');

  useEffect(() => {
    const handleCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      const error = params.get('error');

      if (error) {
        setStatus('error');
        setMessage(`HubSpot authorization failed: ${error}`);
        return;
      }
      if (!code || !state) {
        setStatus('error');
        setMessage('No authorization code received from HubSpot.');
        return;
      }

      try {
        const parsed = parseState(state);
        const nonprofitId =
          typeof parsed?.nonprofit_id === 'string' ? parsed.nonprofit_id : undefined;

        const { error: apiError } = await integrationsApi.completeProviderAuth({
          provider: 'hubspot',
          code,
          state,
          nonprofitId,
        });
        if (apiError) throw apiError;

        setStatus('success');
        setMessage('HubSpot connected successfully!');

        // Only follow a same-origin internal return path from the signed state.
        const candidate = typeof parsed?.return_url === 'string' ? parsed.return_url : '';
        const returnUrl = isSafeInternalPath(candidate) ? candidate : '/dashboard';
        setTimeout(() => {
          window.location.href = `${returnUrl}?hubspot_connected=true`;
        }, 1500);
      } catch (err) {
        setStatus('error');
        setMessage(`Connection failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    };

    void handleCallback();
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: '#fafafa',
        fontFamily: '"Manrope", "Inter", sans-serif',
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
        {status === 'processing' ? (
          <>
            <Loader2 size={48} color="#FF7A59" style={{ animation: 'spin 1s linear infinite' }} />
            <p style={{ marginTop: '1.5rem', fontWeight: 600, color: '#333' }}>{message}</p>
          </>
        ) : null}
        {status === 'success' ? (
          <>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: '#f0fdf4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto',
              }}
            >
              <CheckCircle2 size={36} color="#16a34a" />
            </div>
            <p style={{ marginTop: '1.5rem', fontWeight: 600, color: '#333' }}>{message}</p>
          </>
        ) : null}
        {status === 'error' ? (
          <>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: '#fef2f2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto',
              }}
            >
              <AlertCircle size={36} color="#dc2626" />
            </div>
            <p style={{ marginTop: '1.5rem', fontWeight: 600, color: '#333' }}>{message}</p>
          </>
        ) : null}
      </div>
    </div>
  );
}
