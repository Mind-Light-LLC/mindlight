export type LandingLegalTab = 'privacy' | 'terms' | 'legal';

export const LANDING_COPYRIGHT_NOTICE =
  '© 2026 Mind Light, P.B.C. · mindlight.studio · US-FED & US-CA';

export function parseLandingLegalTab(raw: string | null | undefined): LandingLegalTab | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'privacy' || normalized === 'terms' || normalized === 'legal') {
    return normalized;
  }
  return null;
}

export function landingLegalHref(tab: LandingLegalTab): string {
  return `/?legal=${tab}`;
}

export function scrollToLandingSection(selector: string, reducedMotion: boolean): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';
  if (selector === '#sec-hero') {
    window.scrollTo({ top: 0, behavior });
    const heroInput = document.querySelector<HTMLInputElement>(
      '#sec-hero input[type="search"], #sec-hero input[type="text"], #sec-hero input',
    );
    heroInput?.focus();
    return;
  }
  const target = document.querySelector<HTMLElement>(selector);
  if (target) {
    target.scrollIntoView({ behavior, block: 'start' });
    target.focus({ preventScroll: true });
  }
}
