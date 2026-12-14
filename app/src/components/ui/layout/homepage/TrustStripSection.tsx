import { Link } from 'react-router';

/**
 * Section 4: four static trust pillars. Every claim is verified against code
 * or an existing public page, every link targets a route that exists today
 * (`/security` is a redirect, so the security pillar links `/trust` directly).
 * The 0% fee claim stays donation-scoped: event tickets carry a platform fee.
 */
interface TrustPillar {
  heading: string;
  body: string;
  linkLabel: string;
  to: string;
}

const TRUST_PILLARS: readonly TrustPillar[] = [
  {
    heading: 'Verification is free.',
    body: 'Donations turn on for an organization after free verification.',
    linkLabel: 'Claim your organization',
    to: '/onboarding',
  },
  {
    heading: '0% platform fee on donations.',
    body: "100% of a donation goes to the nonprofit's own Stripe account. We never take a cut.",
    linkLabel: 'See pricing',
    to: '/pricing',
  },
  {
    heading: 'Money never moves trust.',
    body: 'No payment, tier, or partnership ever changes a trust signal.',
    linkLabel: 'Why trust Mind Light',
    to: '/why-trust-us',
  },
  {
    heading: 'Security, in the open.',
    body: 'How we isolate and protect organization data.',
    linkLabel: 'Read the security overview',
    to: '/trust',
  },
];

function TrustStripSection() {
  return (
    <section
      className="hp-flow-section"
      aria-labelledby="hp-trust-heading"
      style={{
        position: 'relative',
        zIndex: 1,
        background: '#071428',
        color: '#f8fafc',
        padding: '4.5rem 1.5rem',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div style={{ maxWidth: '1080px', margin: '0 auto' }}>
        <h2
          id="hp-trust-heading"
          style={{
            fontSize: 'clamp(1.5rem, 3vw, 2.1rem)',
            fontWeight: 900,
            marginBottom: '1.6rem',
          }}
        >
          Built so trust cannot be bought
        </h2>
        <div
          style={{
            display: 'grid',
            gap: '1rem',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          }}
        >
          {TRUST_PILLARS.map((pillar) => (
            <article
              key={pillar.heading}
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '16px',
                padding: '1.2rem 1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                transition: 'border-color 200ms ease',
              }}
            >
              <h3 style={{ fontSize: '0.98rem', fontWeight: 800, margin: 0 }}>{pillar.heading}</h3>
              <p
                style={{
                  fontSize: '0.8rem',
                  color: '#cbd5e1',
                  lineHeight: 1.55,
                  margin: 0,
                  flex: 1,
                }}
              >
                {pillar.body}
              </p>
              <Link
                to={pillar.to}
                style={{
                  color: '#F4DD7E',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: '44px',
                }}
              >
                {pillar.linkLabel}
                <span aria-hidden style={{ marginLeft: '0.3rem' }}>
                  &rsaquo;
                </span>
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default TrustStripSection;
