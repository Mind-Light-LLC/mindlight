import React from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

/** Thank-you view after Stripe redirects back from Checkout. */
export default function PublicGivingThankYouPage() {
  const { nonprofitId = '', campaignId = '' } = useParams<{
    nonprofitId: string;
    campaignId: string;
  }>();
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id');

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: '2rem 1.25rem',
        fontFamily: '"Manrope", system-ui, sans-serif',
        background: '#faf7f0',
      }}
    >
      <div style={{ maxWidth: '520px', margin: '0 auto', textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.5rem', color: '#0f172a' }}>Thank you</h1>
        <p style={{ color: '#475569', fontSize: '0.95rem', lineHeight: 1.6 }}>
          Your payment is processing. You’ll receive a Stripe receipt by email. We’re grateful you
          supported this campaign on Mind Light.
        </p>
        {sessionId ? (
          <p style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Reference: {sessionId.slice(0, 24)}…
          </p>
        ) : null}
        <Link
          to={`/donate/${encodeURIComponent(nonprofitId)}/${encodeURIComponent(campaignId)}`}
          style={{
            display: 'inline-block',
            marginTop: '1rem',
            color: '#635BFF',
            fontWeight: 700,
            fontSize: '0.9rem',
          }}
        >
          Back to campaign
        </Link>
      </div>
    </div>
  );
}
