import React from 'react';
import { Link, useParams } from 'react-router';
import { buildNonprofitProfileUrl } from '@lib/publicProfileRoutes';
import ViewErrorBoundary from '@components/ui/ViewErrorBoundary';
import {
  ATTESTATION_LEDGER_INTRO,
  IRS_LINKS,
  SIGNATURE_DONT_CLAIM_BULLET,
  SIGNATURE_PUBLISH_BULLET,
  TRUST_DISCLAIMER_LEGAL,
  TRUST_SECURITY_BLURB,
  TRUST_TOOLTIP_REGISTRY,
  tierHeadline,
  tierSubtitle,
} from './copy/trustCopy';
import { usePublicVerificationData } from './hooks/usePublicVerificationData';
import { VerificationAttestationTable } from './components/VerificationAttestationTable';

/**
 * Public verification ledger for any EIN — works for orgs on or off Mind Light.
 * Route: `/verify/:ein`
 */
function PublicVerificationPageInner() {
  const { ein } = useParams<{ ein: string }>();
  const s = usePublicVerificationData(ein);

  if (s.loading) {
    return (
      <div style={{ padding: '4rem 1.5rem', maxWidth: 960, margin: '0 auto', color: '#64748b' }}>
        Loading verification data…
      </div>
    );
  }

  if (s.error || !s.einNorm) {
    return (
      <div style={{ padding: '4rem 1.5rem', maxWidth: 560, margin: '0 auto' }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem' }}>
          Verification
        </h1>
        <p style={{ color: '#b91c1c', margin: 0 }}>{s.error}</p>
        <p style={{ color: '#64748b', marginTop: '1rem', lineHeight: 1.6 }}>
          Try again with a nine-digit EIN, for example <strong>/verify/12-3456789</strong> or{' '}
          <strong>/verify/123456789</strong>.
        </p>
        <Link to="/map" style={{ display: 'inline-block', marginTop: '1.5rem', color: '#0369a1' }}>
          ← Back to map
        </Link>
      </div>
    );
  }

  const tier = s.trustSummary?.trust_tier;
  const hasTrustTier = typeof tier === 'number';

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
      <header
        style={{
          borderBottom: '1px solid #e2e8f0',
          background: '#fff',
          padding: '1.25rem 1.5rem',
        }}
      >
        <div
          style={{
            maxWidth: 960,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <Link to="/" style={{ fontWeight: 700, color: '#0f172a', textDecoration: 'none' }}>
            mindlight.studio
          </Link>
          <span style={{ color: '#cbd5e1' }}>/</span>
          <span style={{ color: '#64748b', fontSize: 14 }}>Verify EIN</span>
        </div>
      </header>

      <main style={{ maxWidth: 960, margin: '0 auto', padding: '2.5rem 1.5rem 4rem' }}>
        <h1
          style={{
            fontSize: 'clamp(1.75rem, 4vw, 2.25rem)',
            fontWeight: 800,
            margin: '0 0 0.25rem',
            letterSpacing: -0.5,
          }}
        >
          Public verification
        </h1>
        <p
          style={{ fontSize: 18, color: '#475569', margin: '0 0 2rem', lineHeight: 1.5 }}
          title={TRUST_TOOLTIP_REGISTRY}
        >
          EIN <strong style={{ fontFamily: 'ui-monospace, monospace' }}>{s.einDisplay}</strong>
          {s.nonprofitStub?.name ? (
            <>
              {' '}
              · <span>{s.nonprofitStub.name}</span>
            </>
          ) : null}
        </p>

        <section
          style={{
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: '1.75rem',
            marginBottom: '2rem',
            boxShadow: '0 4px 24px rgba(15,23,42,0.06)',
          }}
        >
          <h2
            style={{
              fontSize: 14,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#64748b',
              margin: '0 0 1rem',
            }}
          >
            Registry summary
          </h2>
          <p style={{ margin: '0 0 0.5rem', fontWeight: 700, fontSize: 18 }}>
            {hasTrustTier ? tierHeadline(tier) : 'Awaiting registry snapshot'}
          </p>
          <p style={{ margin: 0, color: '#475569', lineHeight: 1.65, fontSize: 15 }}>
            {hasTrustTier
              ? tierSubtitle(tier)
              : 'When ingest completes for this EIN, Mind Light publishes a signed attestation ledger below. This page stays useful even before a profile exists on the map.'}
          </p>
          {s.nonprofitStub?.id ? (
            <Link
              to={buildNonprofitProfileUrl(s.nonprofitStub.id)}
              style={{
                display: 'inline-block',
                marginTop: '1.25rem',
                color: '#0369a1',
                fontWeight: 600,
              }}
            >
              Open nonprofit profile →
            </Link>
          ) : null}
        </section>

        <section
          style={{
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: '1.75rem',
            marginBottom: '2rem',
          }}
        >
          <h2
            style={{
              fontSize: 14,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#64748b',
              margin: '0 0 1rem',
            }}
          >
            What we show vs. what we don&apos;t
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '1.5rem',
            }}
          >
            <div>
              <h3 style={{ fontSize: 15, margin: '0 0 0.5rem' }}>We publish</h3>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: '1.15rem',
                  color: '#475569',
                  lineHeight: 1.6,
                  fontSize: 14,
                }}
              >
                <li>Claims sourced from named public IRS datasets</li>
                <li>When each claim was checked</li>
                <li>{SIGNATURE_PUBLISH_BULLET}</li>
              </ul>
            </div>
            <div>
              <h3 style={{ fontSize: 15, margin: '0 0 0.5rem' }}>We don&apos;t claim</h3>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: '1.15rem',
                  color: '#475569',
                  lineHeight: 1.6,
                  fontSize: 14,
                }}
              >
                <li>Program quality or ethical fitness</li>
                <li>Absence of fraud</li>
                <li>{SIGNATURE_DONT_CLAIM_BULLET}</li>
                <li>Donor suitability (consult professionals)</li>
              </ul>
            </div>
          </div>
        </section>

        <section
          style={{
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: '1.75rem',
            marginBottom: '2rem',
          }}
        >
          <h2
            style={{
              fontSize: 14,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#64748b',
              margin: '0 0 1rem',
            }}
          >
            Signed attestations
          </h2>
          <p style={{ fontSize: 14, color: '#64748b', lineHeight: 1.6, margin: '0 0 1.25rem' }}>
            {ATTESTATION_LEDGER_INTRO}
          </p>
          <VerificationAttestationTable rows={s.attestations} signingKey={s.signingKey} />
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2
            style={{
              fontSize: 14,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#64748b',
              margin: '0 0 0.75rem',
            }}
          >
            Direct IRS references
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <SourceChip href={IRS_LINKS.bmf} label="BMF extract" />
            <SourceChip href={IRS_LINKS.pub78} label="Publication 78" />
            <SourceChip href={IRS_LINKS.autoRev} label="Auto-revocation list" />
          </div>
        </section>

        {s.signingKey ? (
          <section
            style={{
              background: '#0f172a',
              color: '#e2e8f0',
              borderRadius: 16,
              padding: '1.75rem',
              marginBottom: '2rem',
            }}
          >
            <h2
              style={{
                fontSize: 14,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#94a3b8',
                margin: '0 0 1rem',
              }}
            >
              Active signing key
            </h2>
            <p
              style={{
                margin: '0 0 0.5rem',
                fontFamily: 'ui-monospace, monospace',
                fontSize: 13,
                wordBreak: 'break-all',
              }}
            >
              {s.signingKey.id} · {s.signingKey.algorithm}
            </p>
            <p style={{ margin: 0, fontSize: 12, color: '#94a3b8', wordBreak: 'break-all' }}>
              {s.signingKey.public_key}
            </p>
          </section>
        ) : null}

        <section style={{ fontSize: 13, color: '#64748b', lineHeight: 1.65 }}>
          <p style={{ margin: '0 0 0.75rem' }}>{TRUST_DISCLAIMER_LEGAL}</p>
          <p style={{ margin: 0 }}>{TRUST_SECURITY_BLURB}</p>
        </section>
      </main>
    </div>
  );
}

function SourceChip({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: 'inline-block',
        padding: '0.45rem 0.9rem',
        borderRadius: 999,
        border: '1px solid #cbd5e1',
        color: '#0369a1',
        textDecoration: 'none',
        fontSize: 14,
        fontWeight: 600,
        background: '#fff',
      }}
    >
      {label} ↗
    </a>
  );
}

export default function PublicVerificationPage() {
  return (
    <ViewErrorBoundary viewName="Public verification">
      <PublicVerificationPageInner />
    </ViewErrorBoundary>
  );
}
