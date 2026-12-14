import { Link } from 'react-router';
import type { PersonaCta } from '@lib/auth/personaNavigation';

/**
 * Persona CTA renderer for the homepage hero and stage marker.
 *
 * Verbatim extraction from HeroSection (PR 177 behavior preserved): renders
 * the primary or secondary CTA of a resolved `PersonaCta` as a glass button
 * or link. `link` becomes a router Link, `scroll` / `openAuth` fire their
 * callbacks, and a missing label renders nothing.
 */
export interface HeroCtaButtonProps {
  cta: PersonaCta;
  variant: 'primary' | 'secondary';
  onExplore?: () => void;
  onOpenAuth?: () => void;
}

function HeroCtaButton({ cta, variant, onExplore, onOpenAuth }: HeroCtaButtonProps) {
  const className =
    variant === 'primary'
      ? 'ml-glass-cta ml-glass-cta--hero ml-glass-cta--aurora-gold'
      : 'ml-glass-cta ml-glass-cta--hero ml-glass-cta--outline-dark';
  const label = variant === 'primary' ? cta.primaryLabel : cta.secondaryLabel;
  const action = variant === 'primary' ? cta.primaryAction : cta.secondaryAction;
  const href = variant === 'primary' ? cta.primaryHref : cta.secondaryHref;

  if (!label) return null;

  if (action === 'scroll') {
    return (
      <button
        type="button"
        className={className}
        style={{ flex: 1, minWidth: '160px' }}
        onClick={onExplore}
      >
        {label}
      </button>
    );
  }

  if (action === 'openAuth') {
    return (
      <button
        type="button"
        className={className}
        style={{ flex: 1, minWidth: '160px' }}
        onClick={onOpenAuth}
      >
        {label}
      </button>
    );
  }

  if (action === 'link' && href) {
    return (
      <Link
        to={href}
        className={className}
        style={{ flex: 1, minWidth: '160px', textDecoration: 'none' }}
      >
        {label}
      </Link>
    );
  }

  return null;
}

export default HeroCtaButton;
