import { useEffect, useState, type RefObject } from 'react';

export type NavSurfaceTone = 'hero' | 'morning' | 'white' | 'evening' | 'closing';

const SPY_ORDER = [
  '#sec-community-workspace',
  '#sec-use-cases',
  '#sec-security',
  '#sec-pricing',
] as const;

interface SectionSurfaceSpec {
  selector: string;
  tone: Exclude<NavSurfaceTone, 'hero'>;
  rgb: string;
}

const SECTION_SURFACES: ReadonlyArray<SectionSurfaceSpec> = [
  { selector: '#sec-use-cases', tone: 'morning', rgb: '246, 241, 230' },
  { selector: '#sec-security', tone: 'morning', rgb: '246, 241, 230' },
  { selector: '#sec-pricing', tone: 'white', rgb: '255, 255, 255' },
  { selector: '#sec-closing', tone: 'closing', rgb: '24, 26, 34' },
];

export interface ScrollChoreographyRefs {
  rootRef: RefObject<HTMLDivElement | null>;
  curtainRef: RefObject<HTMLDivElement | null>;
  heroScrimRef: RefObject<HTMLDivElement | null>;
  heroContentRef: RefObject<HTMLDivElement | null>;
  topFadeRef: RefObject<HTMLDivElement | null>;
  bottomFadeRef?: RefObject<HTMLDivElement | null>;
}

function resolveSurfaceAtY(
  root: HTMLElement,
  probeY: number,
): { tone: Exclude<NavSurfaceTone, 'hero'>; rgb: string } {
  let matched: { tone: Exclude<NavSurfaceTone, 'hero'>; rgb: string } = {
    tone: 'morning',
    rgb: '248, 245, 236',
  };
  for (const spec of SECTION_SURFACES) {
    const el = root.querySelector<HTMLElement>(spec.selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.top <= probeY) {
      matched = { tone: spec.tone, rgb: spec.rgb };
    }
  }
  return matched;
}

export function useHomepageScrollChoreography(
  refs: ScrollChoreographyRefs,
  reducedMotion: boolean,
  targetCurrentClass: string,
): { navTone: NavSurfaceTone } {
  const [navTone, setNavTone] = useState<NavSurfaceTone>('hero');

  useEffect(() => {
    const root = refs.rootRef.current;
    if (!root || typeof window === 'undefined') return undefined;

    const drawSections = Array.from(root.querySelectorAll<HTMLElement>('[data-draw-section]'));
    let drawObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      drawObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            entry.target.classList.toggle('is-drawn', entry.isIntersecting);
            entry.target.setAttribute('data-drawn', entry.isIntersecting ? 'true' : 'false');
          });
        },
        { threshold: 0.07 },
      );
      drawSections.forEach((sec) => drawObserver?.observe(sec));
    }

    const supportsScrollTargetGroup =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('scroll-target-group: auto');

    const syncNativeAria = () => {
      const navLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-nav-spy]'));
      const current = root.querySelector<HTMLAnchorElement>('[data-nav-spy]:target-current');
      navLinks.forEach((link) => {
        link.setAttribute('aria-current', link === current ? 'true' : 'false');
      });
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      const curtain = refs.curtainRef.current;
      if (!curtain) return;
      const curtainTop = curtain.getBoundingClientRect().top;

      // 1. Keep hero headline and CTAs rock-solid (no scroll-induced opacity/scale flicker)
      if (refs.heroContentRef.current) {
        refs.heroContentRef.current.style.opacity = '1';
        refs.heroContentRef.current.style.transform = 'none';
      }

      // 2. Adaptive Surface Lookup for Top Navbar
      const topSurface = resolveSurfaceAtY(root, 78);

      if (refs.topFadeRef.current) {
        refs.topFadeRef.current.style.opacity = '0';
        refs.topFadeRef.current.style.background = `linear-gradient(180deg, rgba(${topSurface.rgb}, 0.92) 0%, rgba(${topSurface.rgb}, 0.44) 54%, rgba(${topSurface.rgb}, 0) 100%)`;
      }

      if (refs.bottomFadeRef?.current) {
        refs.bottomFadeRef.current.style.opacity = '0';
      }

      // 3. Adaptive Fixed Navbar Tone (matches every light and dark window section)
      const nextTone: NavSurfaceTone = curtainTop <= 68 ? topSurface.tone : 'hero';
      setNavTone((prev) => (prev === nextTone ? prev : nextTone));

      // 5. Scroll-Spy Synchronization
      if (supportsScrollTargetGroup) {
        syncNativeAria();
        window.requestAnimationFrame(syncNativeAria);
      } else {
        let activeSel: string | null = null;
        for (const sel of SPY_ORDER) {
          const secEl = root.querySelector<HTMLElement>(sel);
          if (secEl && secEl.getBoundingClientRect().top <= 200) {
            activeSel = sel;
          }
        }
        const navLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-nav-spy]'));
        navLinks.forEach((link) => {
          const isActive = link.getAttribute('href') === activeSel;
          link.classList.toggle(targetCurrentClass, isActive);
          link.setAttribute('aria-current', isActive ? 'true' : 'false');
        });
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    if (supportsScrollTargetGroup) {
      document.addEventListener('scrollend', syncNativeAria);
    }
    update();

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (supportsScrollTargetGroup) {
        document.removeEventListener('scrollend', syncNativeAria);
      }
      drawObserver?.disconnect();
    };
  }, [reducedMotion, refs, targetCurrentClass]);

  return { navTone };
}
