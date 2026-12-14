/**
 * Lightweight public nonprofit profile page stub at /nonprofit/:id.
 */
import type { CSSProperties } from 'react';
import { useNavigate, useParams } from 'react-router';
import PageMeta, { SITE } from '@components/ui/PageMeta';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import { useDiscoveryProfile } from '../DiscoveryProfileSheet/hooks/useDiscoveryProfile';
import { slugifyOrgName } from '../DiscoveryProfileSheet/utils/discoveryProfileRouting';
import { resolvePreviewModel } from '../previewProfile/previewProfileModel';
import { buildNonprofitJsonLd, buildProfileMeta } from './nonprofitProfileMeta';

const darkStage: CSSProperties = {
  minHeight: '100vh',
  background: '#050506',
  color: '#f4f4f3',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontFamily: '"Manrope", system-ui, sans-serif',
  padding: '2rem',
  textAlign: 'center',
};

export function NonprofitProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { nonprofit, isLoading, isError } = useDiscoveryProfile(id ?? null);

  if (isLoading) {
    return (
      <div style={darkStage}>
        <span style={{ color: '#D4AF37', fontWeight: 700, letterSpacing: '2px' }}>LOADING…</span>
      </div>
    );
  }

  if (isError || !nonprofit) {
    return (
      <>
        <PageMeta
          title="Nonprofit not found"
          description="We couldn't find this organization in the Mind Light directory."
          path={`/nonprofit/${id ?? ''}`}
          noindex
        />
        <div style={darkStage}>
          <div>
            <h1 style={{ fontSize: '1.6rem', marginBottom: '0.75rem' }}>Organization not found</h1>
            <p style={{ color: 'rgba(244,244,243,0.6)', marginBottom: '1.5rem' }}>
              This organization may be unlisted or the link may be out of date.
            </p>
            <button
              type="button"
              onClick={() => navigate('/map')}
              style={{
                padding: '0.9rem 2rem',
                background: '#D4AF37',
                color: '#000',
                border: 0,
                borderRadius: 10,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Explore the Discovery Map
            </button>
          </div>
        </div>
      </>
    );
  }

  const record = nonprofit as unknown as Record<string, unknown>;
  const model = resolvePreviewModel(record);
  const path = `/nonprofit/${slugifyOrgName(model.name)}`;
  const meta = buildProfileMeta(model, record);
  const jsonLd = buildNonprofitJsonLd(model, record, `${SITE.url}${path}`);
  const websiteHref = safeExternalHref(model.websiteUrl);

  return (
    <>
      <PageMeta
        title={meta.title}
        description={meta.description}
        path={path}
        image={meta.image}
        type="page"
        jsonLd={jsonLd}
      />
      <main style={darkStage}>
        <div style={{ maxWidth: '40rem' }}>
          {model.kicker ? (
            <p style={{ color: 'rgba(244,244,243,0.65)', marginBottom: '0.5rem' }}>
              {model.kicker}
            </p>
          ) : null}
          <h1 style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>{model.name}</h1>
          {model.purpose.text ? (
            <p style={{ color: 'rgba(244,244,243,0.8)', lineHeight: 1.6, marginBottom: '1.5rem' }}>
              {model.purpose.text}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            {websiteHref ? (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: '0.9rem 1.5rem',
                  border: '1px solid rgba(244,244,243,0.2)',
                  color: '#f4f4f3',
                  borderRadius: 10,
                  textDecoration: 'none',
                  fontWeight: 600,
                }}
              >
                Visit website
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => navigate('/map')}
              style={{
                padding: '0.9rem 2rem',
                background: '#D4AF37',
                color: '#000',
                border: 0,
                borderRadius: 10,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Explore the Discovery Map
            </button>
          </div>
        </div>
      </main>
    </>
  );
}
