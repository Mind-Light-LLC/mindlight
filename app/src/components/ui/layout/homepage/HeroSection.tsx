import type { PersonaCta } from '@lib/auth/personaNavigation';
import { useDevice } from '@contexts/DeviceContext';
import HeroCtaButton from './HeroCtaButton';
import PersonaDoorRow from './PersonaDoorRow';

/**
 * Section 1: quiet hero over the live globe backdrop. One h1, the corrected
 * tagline, the persona-aware CTA pair, the three-door persona row for
 * signed-out visitors, and the OPEN THE NETWORK chevron. The product (the
 * map underneath) is the demo; no simulated activity panels.
 */
export type HeroSectionProps = {
  showArrow: boolean;
  scrollToContent: () => void;
  personaCta: PersonaCta;
  /** Drives the PersonaDoorRow mount (signed-in users get the persona CTA instead). */
  signedOut: boolean;
  onExplore?: () => void;
  onOpenAuth?: () => void;
  loadingPhase?: 'globe' | 'markers' | 'hero' | 'navbar' | 'network';
};

const HERO_BG =
  'radial-gradient(ellipse 120% 90% at 20% 15%, rgba(212, 175, 55, 0.1) 0%, transparent 45%), radial-gradient(ellipse 80% 60% at 85% 75%, rgba(110, 196, 255, 0.08) 0%, transparent 50%)';

const HeroSection = ({
  showArrow,
  scrollToContent,
  personaCta,
  signedOut,
  onExplore,
  onOpenAuth,
  loadingPhase,
}: HeroSectionProps) => {
  const { shouldReduceMotion } = useDevice();
  const handleExplore = onExplore ?? scrollToContent;
  const showHero = !loadingPhase || ['hero', 'navbar', 'network'].includes(loadingPhase);

  return (
    <section
      style={{
        position: 'relative',
        height: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        scrollSnapAlign: 'start',
        scrollSnapStop: 'always',
        background: HERO_BG,
        zIndex: 1,
        overflow: 'hidden',
      }}
    >
      {/* Background dots */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.04,
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      {/* Vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.04) 0%, rgba(0, 0, 0, 0.42) 100%)',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: '980px',
          padding: '0 2rem',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            textAlign: 'center',
            maxWidth: '680px',
            padding: '1.8rem 2.2rem',
            borderRadius: '32px',
            background: `
              linear-gradient(160deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.01) 38%, rgba(255, 255, 255, 0) 60%, rgba(212, 175, 55, 0.02) 100%),
              radial-gradient(ellipse at center, rgba(0, 0, 0, 0.20) 0%, rgba(0, 0, 0, 0.05) 72%)
            `,
            backdropFilter: 'blur(16px) saturate(1.2)',
            WebkitBackdropFilter: 'blur(16px) saturate(1.2)',
            border: '1px solid rgba(212, 175, 55, 0.22)',
            boxShadow: `
              inset 0 1px 0 rgba(255, 255, 255, 0.12),
              inset 0 -1px 0 rgba(0, 0, 0, 0.45),
              inset 0 0 0 1px rgba(255, 255, 255, 0.03),
              0 24px 50px -16px rgba(0, 0, 0, 0.50),
              0 12px 30px -12px rgba(0, 0, 0, 0.40),
              0 4px 12px -4px rgba(212, 175, 55, 0.15)
            `,
            opacity: showHero ? 1 : 0,
            transform: showHero ? 'translateY(0)' : 'translateY(15px)',
            transition:
              'opacity 1200ms cubic-bezier(0.16, 1, 0.3, 1), transform 1200ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <h1
            style={{
              fontSize: 'clamp(2.4rem, 6.5vw, 4.8rem)',
              fontWeight: '900',
              marginBottom: 'clamp(0.4rem, 0.8vw, 0.6rem)',
              color: '#fff',
              fontFamily: '"Manrope", sans-serif',
              letterSpacing: '-0.08em',
              lineHeight: '0.92',
            }}
          >
            Mind{' '}
            <span
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #F4DD7E 0%, #E5C24E 26%, #D4AF37 50%, #B58B1A 74%, #8F6B0F 88%, #C9A02C 100%)',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                color: 'transparent',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Light
            </span>
            .
          </h1>

          <p
            style={{
              fontSize: 'clamp(0.92rem, 1.2vw, 1.08rem)',
              color: '#f8fafc',
              marginBottom: 'clamp(1.1rem, 1.6vw, 1.6rem)',
              fontFamily: '"Manrope", sans-serif',
              lineHeight: '1.45',
              opacity: 0.9,
            }}
          >
            Where nonprofits manage their work, and funders see a verified record.
          </p>

          {/* Signed-out visitors lead with the three persona doors (no
              "Get started" CTA). Signed-in users keep their persona CTA pair. */}
          {!signedOut && (
            <div
              className="hp-hero-cta-row"
              style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}
            >
              <HeroCtaButton
                cta={personaCta}
                variant="primary"
                onExplore={handleExplore}
                onOpenAuth={onOpenAuth}
              />
              <HeroCtaButton
                cta={personaCta}
                variant="secondary"
                onExplore={handleExplore}
                onOpenAuth={onOpenAuth}
              />
              <style>
                {`
                  @media (max-width: 767px) {
                    .hp-hero-cta-row {
                      flex-direction: column;
                      align-items: stretch;
                    }
                  }
                `}
              </style>
            </div>
          )}

          {signedOut && <PersonaDoorRow />}
        </div>
      </div>

      {showArrow && (
        <div
          onClick={scrollToContent}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              scrollToContent();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Open the network"
          style={{
            position: 'absolute',
            bottom: '2rem',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            cursor: 'pointer',
            animation: shouldReduceMotion ? 'none' : 'bounce 2s infinite',
          }}
        >
          <span
            style={{
              fontFamily: '"Manrope", sans-serif',
              fontSize: '0.7rem',
              color: '#fff',
              letterSpacing: '0.2em',
              marginBottom: '0.5rem',
              opacity: 0.8,
              fontWeight: '800',
            }}
          >
            OPEN THE NETWORK
          </span>
          <div
            style={{
              width: '20px',
              height: '20px',
              borderBottom: '2px solid #D4AF37',
              borderRight: '2px solid #D4AF37',
              transform: 'rotate(45deg)',
            }}
          />
        </div>
      )}
    </section>
  );
};

export default HeroSection;
