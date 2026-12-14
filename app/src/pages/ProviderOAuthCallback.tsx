// Generic integration OAuth callback handler.
// Loaded when an OAuth provider (Mailchimp, Blackbaud, ...) redirects back after
// the org grants access. Exchanges the auth code via integration-api
// (complete-provider-auth), which verifies the signed OAuth state and binds the
// connector to the org, then lands the user back where they started.
//
// Provider-specific flows that need extra handling (QuickBooks realmId, HubSpot)
// keep their own callback pages; this covers the plain code+state exchange.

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

export interface ProviderOAuthCallbackProps {
  provider: string;
  /** Display label, e.g. "Mailchimp". Defaults to a capitalized provider key. */
  label?: string;
  /** Brand accent for the spinner. */
  accent?: string;
}

export default function ProviderOAuthCallback({
  provider,
  label,
  accent = '#D4AF37',
}: ProviderOAuthCallbackProps): JSX.Element {
  const name = label || provider.charAt(0).toUpperCase() + provider.slice(1);
  const [status, setStatus] = useState<Status>('processing');
  const [message, setMessage] = useState(`Connecting your ${name} account...`);

  useEffect(() => {
    const handleCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      const error = params.get('error');

      if (error) {
        setStatus('error');
        setMessage(`${name} authorization failed: ${error}`);
        return;
      }
      if (!code || !state) {
        setStatus('error');
        setMessage(`No authorization code received from ${name}.`);
        return;
      }

      try {
        const parsed = parseState(state);
        const nonprofitId =
          typeof parsed?.nonprofit_id === 'string' ? parsed.nonprofit_id : undefined;

        const { error: apiError } = await integrationsApi.completeProviderAuth({
          provider,
          code,
          state,
          nonprofitId,
        });
        if (apiError) throw apiError;

        setStatus('success');
        setMessage(`${name} connected successfully!`);

        const candidate = typeof parsed?.return_url === 'string' ? parsed.return_url : '';
        const returnUrl = isSafeInternalPath(candidate) ? candidate : '/dashboard';
        setTimeout(() => {
          window.location.href = `${returnUrl}?connected=${encodeURIComponent(provider)}`;
        }, 1500);
      } catch (err) {
        setStatus('error');
        setMessage(`Connection failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    };

    void handleCallback();
  }, [provider, name]);

  const iconWrap = (bg: string, node: React.ReactNode) => (
    <div
      style={{
        width: 64,
        height: 64,
        borderRadius: '50%',
        background: bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        margin: '0 auto',
      }}
    >
      {node}
    </div>
  );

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
          <Loader2 size={48} color={accent} style={{ animation: 'spin 1s linear infinite' }} />
        ) : null}
        {status === 'success'
          ? iconWrap('#f0fdf4', <CheckCircle2 size={36} color="#16a34a" />)
          : null}
        {status === 'error' ? iconWrap('#fef2f2', <AlertCircle size={36} color="#dc2626" />) : null}
        <p style={{ marginTop: '1.5rem', fontWeight: 600, color: '#333' }}>{message}</p>
      </div>
    </div>
  );
}
