/**
 * The public volunteer page at `/volunteer/:orgRef`.
 *
 * This route is the thing T082 was opened against: the workspace's Promote tab
 * printed `mindlight.studio/volunteer/<slug>` and told nonprofits to hand it
 * out, and no such route existed. Every affordance on this page reaches
 * something real, and where the product cannot yet do a thing, the page says so
 * rather than showing a control that does nothing.
 *
 * What it reads. `useDiscoveryProfile` is the same anon-safe fetch that serves
 * `/nonprofit/:id`, so no new query and no new column reaches an anonymous
 * caller here. It already returned `volunteer_opportunities` filtered to
 * `status = 'active'`; nothing rendered them. Publishing is enforced in the
 * database (`volunteer_opportunities_select_norm` grants anon SELECT only on
 * active rows), so a draft posting cannot reach this page even if the filter
 * were dropped.
 *
 * What it does NOT do, deliberately: write a signup row. `volunteer_signups`
 * requires a `profile_id`, so capturing a stranger without an account needs
 * either a schema change or a service-role edge function, both of which are red
 * tier. Until one exists, the capture channel is a prefilled mail draft to the
 * address the organization published, which reaches a human today. See the
 * feature README.
 */
import { useEffect, useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { track } from '@/api';
import PageMeta from '@components/ui/PageMeta';
import { OrgLogo } from '@components/ui';
import { onAccentText, resolveOrgTheme, type OrgAppearance } from '@features/artifacts';
import { buildNonprofitProfileUrl, slugifyOrgName } from '@lib/publicProfileRoutes';
import { useDiscoveryProfile } from './publicOrgProfile/useDiscoveryProfile';
import { VolunteerOpportunityCard } from './VolunteerOpportunityCard';
import { toPublicOpportunities, type PublicVolunteerOpportunity } from './volunteerPublicModel';
import { buildVolunteerSignupPath, VOLUNTEER_EMBED_PARAM } from './volunteerSignupLinks';

const FONT = "'Manrope', system-ui, sans-serif";

const stage: React.CSSProperties = {
  minHeight: '100vh',
  background: '#faf9f7',
  fontFamily: FONT,
  color: '#141414',
  padding: '3rem 1.25rem 4rem',
};

const centered: React.CSSProperties = {
  ...stage,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
};

const shell: React.CSSProperties = {
  maxWidth: 820,
  margin: '0 auto',
  display: 'flex',
  flexDirection: 'column',
  gap: '1.75rem',
};

export function VolunteerSignupPage() {
  const { orgRef } = useParams();
  const [searchParams] = useSearchParams();
  const embed = searchParams.get(VOLUNTEER_EMBED_PARAM) === '1';
  const { nonprofit, resolvedId, isLoading, isError } = useDiscoveryProfile(orgRef ?? null);

  // Fire and forget, same pattern as the hosted giving page. This is what makes
  // the Promote tab's page-view number a measurement rather than a guess: it
  // counts THIS event and nothing else.
  useEffect(() => {
    if (!resolvedId) return;
    track('volunteer_page_view', { nonprofit_id: resolvedId, embed }).catch(() => {});
  }, [resolvedId, embed]);

  const record = (nonprofit ?? null) as Record<string, unknown> | null;
  const opportunities = useMemo(
    () => toPublicOpportunities((record?.volunteer_opportunities as unknown[]) ?? null),
    [record?.volunteer_opportunities],
  );

  if (isLoading) {
    return (
      <div style={centered}>
        <span style={{ fontWeight: 700, letterSpacing: 1, color: '#8a8a8a' }}>LOADING…</span>
      </div>
    );
  }

  if (isError || !record) {
    return (
      <>
        <PageMeta
          title="Volunteer page not found"
          description="We could not find this organization in the Mind Light directory."
          path={buildVolunteerSignupPath(orgRef ?? '')}
          noindex
        />
        <div style={centered}>
          <div style={{ maxWidth: 420 }}>
            <h1 style={{ fontSize: '1.5rem', marginBottom: '0.75rem' }}>Organization not found</h1>
            <p style={{ color: '#6a6a6a', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              This link may be out of date, or the organization may be unlisted.
            </p>
            <a href="/map" style={{ color: '#7c3aed', fontWeight: 800 }}>
              Explore the Discovery Map
            </a>
          </div>
        </div>
      </>
    );
  }

  const name = (record.name as string | null) ?? 'This organization';
  const theme = resolveOrgTheme({
    appearance: (record.appearance ?? null) as OrgAppearance | null,
    theme_color: (record.theme_color as string | null | undefined) ?? null,
  });
  const onAccent = onAccentText(theme.accent);
  const slug = slugifyOrgName(name) || resolvedId || (orgRef ?? '');
  const profileHref = buildNonprofitProfileUrl(slug);
  const orgEmail =
    (record.contact_email as string | null) || (record.email as string | null) || null;
  const purpose =
    (record.ai_impact_summary as string | null) ||
    (record.mission_statement as string | null) ||
    (record.description as string | null) ||
    null;

  // The Promote subtab counts exactly these two events, so both numbers it
  // shows are of this funnel: opened the form, and the door accepted the row.
  const handleEnquire = (opportunity: PublicVolunteerOpportunity) => {
    track('volunteer_enquiry_started', {
      nonprofit_id: resolvedId,
      opportunity_id: opportunity.id,
    }).catch(() => {});
  };
  const handleSubmitted = (opportunity: PublicVolunteerOpportunity, enquiryId: string | null) => {
    track('volunteer_enquiry_submitted', {
      nonprofit_id: resolvedId,
      opportunity_id: opportunity.id,
      enquiry_id: enquiryId,
    }).catch(() => {});
  };

  return (
    <>
      <PageMeta
        title={`Volunteer with ${name}`}
        description={
          opportunities.length > 0
            ? `${opportunities.length} open volunteer ${
                opportunities.length === 1 ? 'opportunity' : 'opportunities'
              } with ${name}. See what they need and reach the team directly.`
            : `${name} is not recruiting volunteers right now.`
        }
        path={buildVolunteerSignupPath(slug)}
        image={(record.logo_url as string | null) ?? undefined}
        // A page with nothing on it is not worth a crawl, and indexing it would
        // put an empty result in front of someone searching to help.
        noindex={opportunities.length === 0}
      />
      <div style={embed ? { ...stage, minHeight: 0, padding: '1.25rem' } : stage}>
        <div style={shell}>
          {!embed && (
            <header style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <OrgLogo
                src={(record.logo_url as string | null) ?? null}
                name={name}
                className="volunteer-public-logo"
              />
              <div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    letterSpacing: 1.2,
                    textTransform: 'uppercase',
                    color: theme.accent,
                  }}
                >
                  Volunteer with
                </p>
                <h1 style={{ margin: '0.15rem 0 0', fontSize: '1.9rem', fontWeight: 900 }}>
                  {name}
                </h1>
              </div>
            </header>
          )}

          {!embed && purpose && (
            <p style={{ margin: 0, fontSize: '1rem', lineHeight: 1.7, color: '#4a4a4a' }}>
              {purpose}
            </p>
          )}

          {opportunities.length === 0 ? (
            <div
              style={{
                background: '#fff',
                border: '1px solid rgba(0,0,0,0.08)',
                borderRadius: 16,
                padding: '2rem',
                textAlign: 'center',
              }}
            >
              <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.1rem', fontWeight: 800 }}>
                No open volunteer roles right now
              </h2>
              <p style={{ margin: '0 0 1.25rem', color: '#6a6a6a', lineHeight: 1.6 }}>
                {name} has not published any volunteer opportunities yet. Their profile has other
                ways to get involved.
              </p>
              <a
                href={profileHref}
                style={{
                  display: 'inline-block',
                  padding: '0.7rem 1.3rem',
                  borderRadius: 10,
                  background: theme.accent,
                  color: onAccent,
                  fontWeight: 800,
                  textDecoration: 'none',
                  fontSize: '0.85rem',
                }}
              >
                See {name}
              </a>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {opportunities.map((opportunity) => (
                <VolunteerOpportunityCard
                  key={opportunity.id}
                  opportunity={opportunity}
                  accent={theme.accent}
                  onAccent={onAccent}
                  nonprofitId={resolvedId ?? (record.id as string)}
                  orgName={name}
                  fallbackEmail={opportunity.contactEmail || orgEmail}
                  onEnquire={handleEnquire}
                  onSubmitted={handleSubmitted}
                />
              ))}
            </div>
          )}

          <footer style={{ fontSize: '0.8rem', color: '#8a8a8a' }}>
            <a href={profileHref} style={{ color: '#6a6a6a', fontWeight: 700 }}>
              More about {name}
            </a>
          </footer>
        </div>
      </div>
    </>
  );
}

export default VolunteerSignupPage;
