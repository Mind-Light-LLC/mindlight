// QuickBooks OAuth callback handler
// This page is loaded when Intuit redirects back after consent
// It exchanges the auth code for tokens via integration-api and redirects to dashboard

import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { integrationsApi } from '@api';
import { isSafeInternalPath } from '@lib/auth/postAuthLanding';

const parseState = (state: string | null) => {
  if (!state) return null;
  try {
    return JSON.parse(state);
  } catch {
    return null;
  }
};

const QuickBooksAuthCallback = () => {
  const [status, setStatus] = useState('processing'); // 'processing' | 'success' | 'error'
  const [message, setMessage] = useState('Connecting your QuickBooks account...');

  useEffect(() => {
    const handleCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      const realmId = params.get('realmId');
      const error = params.get('error');

      if (error) {
        setStatus('error');
        setMessage(`QuickBooks authorization failed: ${error}`);
        return;
      }

      if (!code || !state) {
        setStatus('error');
        setMessage('No authorization code received from QuickBooks.');
        return;
      }

      try {
        const parsedState = parseState(state);

        // Exchange the auth code for tokens via the integration-api edge function
        const { error: apiError } = await integrationsApi.quickbooksCallback({
          code,
          state,
          realmId,
          nonprofitId: parsedState?.nonprofit_id || undefined,
        });

        if (apiError) throw apiError;

        // Kick the first sync so the books arrive without a trip to Settings >
        // Integrations. Fire-and-forget, same pattern as ApiKeyConnect: the
        // redirect must not wait on a full ledger pull, and the sync's outcome
        // is recorded server-side in integration_sync_runs either way.
        const syncNonprofitId = parsedState?.nonprofit_id;
        if (syncNonprofitId) {
          void integrationsApi.quickbooksSync({ nonprofitId: syncNonprofitId, fullSync: true });
        }

        setStatus('success');
        setMessage('QuickBooks connected successfully!');

        // Only follow a same-origin internal return path. Never redirect to an
        // attacker-supplied absolute/external URL embedded in the OAuth state.
        const candidateReturn =
          typeof parsedState?.return_url === 'string' ? parsedState.return_url : '';
        const returnUrl = isSafeInternalPath(candidateReturn) ? candidateReturn : '/dashboard-v2';

        // Redirect after short delay
        setTimeout(() => {
          window.location.href = `${returnUrl}?qb_connected=true`;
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
            <Loader2 size={48} color="#2CA01C" style={{ animation: 'spin 1s linear infinite' }} />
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
              <CheckCircle2 size={36} color="#2CA01C" />
            </div>
            <h3 style={{ marginTop: '1rem', fontWeight: '700', color: '#1a1a1a' }}>Connected!</h3>
            <p style={{ color: '#666', fontSize: '0.9rem' }}>{message}</p>
            <p style={{ color: '#888', fontSize: '0.75rem' }}>Redirecting to dashboard...</p>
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
              onClick={() => {
                window.location.href = '/dashboard-v2';
              }}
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
              Back to Dashboard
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

export default QuickBooksAuthCallback;
