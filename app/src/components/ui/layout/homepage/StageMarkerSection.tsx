import type { PersonaCta } from '@lib/auth/personaNavigation';
import HeroCtaButton from './HeroCtaButton';
import PersonaDoorRow from './PersonaDoorRow';

/**
 * Section 5: plain pre-launch stage marker. States where the platform
 * actually is (honest framing, founder-ratified posture sentence) and repeats
 * the persona CTA exactly once. Opaque background so the pinned cosmic stage
 * never bleeds through.
 */
export interface StageMarkerSectionProps {
  personaCta: PersonaCta;
  signedOut: boolean;
  onExplore?: () => void;
  onOpenAuth?: () => void;
}

function StageMarkerSection({
  personaCta,
  signedOut,
  onExplore,
  onOpenAuth,
}: StageMarkerSectionProps) {
  return (
    <section
      className="hp-flow-section"
      aria-labelledby="hp-stage-heading"
      style={{
        position: 'relative',
        zIndex: 1,
        background: '#02030a',
        color: '#f8fafc',
        padding: '4.5rem 1.5rem 5.5rem',
        textAlign: 'center',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div style={{ maxWidth: '640px', margin: '0 auto' }}>
        <h2
          id="hp-stage-heading"
          style={{
            fontSize: 'clamp(1.4rem, 2.8vw, 1.9rem)',
            fontWeight: 900,
            marginBottom: '0.8rem',
          }}
        >
          Mind Light is pre-launch.
        </h2>
        <p
          style={{
            fontSize: '0.92rem',
            color: '#cbd5e1',
            lineHeight: 1.6,
            margin: '0 0 1.6rem',
          }}
        >
          The directory is live. Donations turn on per organization after free verification.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <HeroCtaButton
            cta={personaCta}
            variant="primary"
            onExplore={onExplore}
            onOpenAuth={onOpenAuth}
          />
        </div>
        {signedOut && <PersonaDoorRow compact />}
      </div>
    </section>
  );
}

export default StageMarkerSection;
