/**
 * Navbar — orchestrator component.
 *
 * Refactored from 814 lines → ~210 lines by extracting:
 * - navbar/DropdownContent.jsx (PlatformContent, SolutionsContent, ResourcesContent)
 * - navbar/MobileNavMenu.jsx (mobile fullscreen portal menu)
 * - navbar/NavContent.jsx (the actual nav bar — desktop & compact modes)
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import {
  hasDashboardWorkspace,
  resolveDashboardUrlFromProfile,
  resolvePublicPersonaCTAs,
} from '@lib/auth/personaNavigation';
import { ROUTE_THEMES } from '@/config/navigation';
import { pageSurface, pageSurfaceAlpha, surfaceNameFor } from '@styles/pageSurface';
import MobileNavMenu from './navbar/MobileNavMenu';
import NavContent from './navbar/NavContent';
import { resolvePersonaPillTarget } from './navbar/NavAuthActions';
import { readCachedPersonaPill, writeCachedPersonaPill } from '@lib/auth/personaPillCache';
import DesktopDropdown from './navbar/DesktopDropdown';
import { isSimplifiedLandingEnabled } from '@features/simple-landing';
import { HOMEPAGE_SCROLL_CAPABILITIES_MIN_VH } from './homepage/homepageCapabilitiesPhrases';

// ─── Theme helper ────────────────────────────────────────────────────
const THEMES = {
  default: {
    bg: 'rgba(10, 10, 10, 0.98)',
    text: '#fff',
    subText: '#9ca3af',
    hoverBg: 'rgba(212, 175, 55, 0.08)',
    accent: '#D4AF37',
  },
  vellum: {
    bg: 'rgba(245, 245, 240, 0.98)',
    text: '#000',
    subText: '#6b7280',
    hoverBg: 'rgba(0, 0, 0, 0.03)',
    accent: '#000',
  },
  gold: {
    bg: 'rgba(212, 175, 55, 0.98)',
    text: '#000',
    subText: 'rgba(0,0,0,0.6)',
    hoverBg: 'rgba(0, 0, 0, 0.05)',
    accent: '#000',
  },
};

// Theme resolution helper — reads from the centralized ROUTE_THEMES config.
// Blog routes are keyed by prefix, not listed individually: ROUTE_THEMES is a
// plain object lookup and can't express the dynamic /resources/blog/:slug
// post route, so it's special-cased here to share the blog's vellum theme
// (BLOG.bg in blogStyles.ts) across the index and every post.
const resolveRouteTheme = (pathname) => {
  if (pathname.startsWith('/resources/blog')) return 'vellum';
  return ROUTE_THEMES[pathname] || 'default';
};

/**
 * Simplified landing (default ON): '/' is the paper find-your-nonprofit page.
 * Nav reveals immediately and uses the light vellum theme.
 *
 * This file is now the ONLY consumer of the flag. Routing stopped reading it
 * when the cosmic homepage was retired from homeMapWorkRoutes.tsx, so
 * VITE_SIMPLIFIED_LANDING_FLOW=0 changes nav chrome on '/' and nothing else. It
 * does NOT restore the cosmic homepage, and it does NOT redirect /map, which is
 * what this comment used to promise (corrected 2026-08-16, T001).
 */
const SIMPLIFIED_LANDING = isSimplifiedLandingEnabled();

// ─── Main Navbar ─────────────────────────────────────────────────────
interface NavbarProps {
  _introComplete?: boolean;
  sideOffset?: number;
  /**
   * Pixels to push the fixed nav down, so an announcement strip can sit above
   * it instead of under it. 0 when no strip is showing.
   */
  topOffset?: number;
}

const Navbar = ({ _introComplete, sideOffset: _sideOffset = 0, topOffset = 0 }: NavbarProps) => {
  const { user, profile } = useAuth();
  const { profileLoading } = useProfile();
  // Dashboard link state still feeds the marketing dropdown contents
  // (getPermittedNavigation / resolveNavTo); the signed-in chrome itself is
  // persona-driven via resolvePublicPersonaCTAs (single landing policy).
  const showDashboardLink = hasDashboardWorkspace(profile);
  const dashboardUrl = resolveDashboardUrlFromProfile(profile);
  const personaCta = useMemo(
    () => resolvePublicPersonaCTAs({ user, profile: profile ?? null, profileLoading }),
    [user, profile, profileLoading],
  );
  // Optimistic pill: the live personaCta renders no pill until the serialized
  // session -> profile -> workspace-access chain resolves. While that is still
  // loading, fall back to this user's last-known pill so the signed-in chrome
  // paints instantly instead of showing an empty slot. The user-id-keyed cache
  // means a stale entry is never shown to a different or signed-out user.
  const effectivePersonaCta = useMemo(() => {
    if (!user || resolvePersonaPillTarget(personaCta)) return personaCta;
    const cached = readCachedPersonaPill(user.id);
    if (!cached) return personaCta;
    return {
      ...personaCta,
      primaryLabel: cached.label,
      primaryCompactLabel: cached.label,
      primaryAction: 'link' as const,
      primaryHref: cached.href,
    };
  }, [personaCta, user]);
  // Persist the resolved pill so the next load can repaint it optimistically.
  useEffect(() => {
    if (user) writeCachedPersonaPill(user.id, personaCta);
  }, [user, personaCta]);
  const location = useLocation();
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [scrollY, setScrollY] = useState(0);
  const [windowHeight, setWindowHeight] = useState(window.innerHeight);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeTimeoutRef = useRef(null);
  const rafRef = useRef(null);

  const [revealed, setRevealed] = useState(location.pathname !== '/' || SIMPLIFIED_LANDING);

  useEffect(() => {
    if (location.pathname !== '/' || SIMPLIFIED_LANDING) {
      setRevealed(true);
      return undefined;
    }
    const handleReveal = () => setRevealed(true);
    window.addEventListener('hpNavbarReveal', handleReveal);
    return () => window.removeEventListener('hpNavbarReveal', handleReveal);
  }, [location.pathname]);

  const isCompact = windowWidth < 1024;

  // Throttled scroll via rAF
  useEffect(() => {
    const handleScroll = () => {
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        setScrollY(window.scrollY);
        rafRef.current = null;
      });
    };
    const handleHPScroll = (e) => {
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        setScrollY(e.detail.scrollY);
        rafRef.current = null;
      });
    };
    const handleResize = () => {
      setWindowHeight(window.innerHeight);
      setWindowWidth(window.innerWidth);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('hpScroll', handleHPScroll);
    window.addEventListener('resize', handleResize);
    setScrollY(0);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('hpScroll', handleHPScroll);
      window.removeEventListener('resize', handleResize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [location.pathname]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const handleMenuToggle = useCallback(() => {
    setMobileMenuOpen((prev) => !prev);
  }, []);

  const handleMouseEnter = useCallback((menu) => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    setActiveDropdown(menu);
  }, []);

  const handleMouseLeave = useCallback(() => {
    closeTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 500);
  }, []);

  // Simplified landing '/': the dark video hero occupies roughly the first
  // viewport; below it the "see it work" arc is light paper. The nav therefore
  // wears the light-text 'default' theme over the video and flips to dark-text
  // 'vellum' once scrolled past the hero. Boundary kept at 85% so the flip
  // lands just before the hero leaves view.
  const landingOverHero =
    SIMPLIFIED_LANDING && location.pathname === '/' && scrollY < windowHeight * 0.85;

  const currentTheme = useMemo(() => {
    // Simplified landing: dark video hero → light nav; light below-fold → vellum.
    if (SIMPLIFIED_LANDING && location.pathname === '/') {
      return scrollY < windowHeight * 0.85 ? 'default' : 'vellum';
    }
    // Non-homepage routes: look up theme from the centralized config
    if (location.pathname !== '/') return resolveRouteTheme(location.pathname);
    // Homepage: one theme per viewport band (keep in sync with Homepage.tsx order).
    // Hero (dark) → Scroll capabilities (white) → Nonprofit #F5F5F0 → Mission #1a1a1a → Platforms #F5F5F0
    const capRatio = HOMEPAGE_SCROLL_CAPABILITIES_MIN_VH / 100;
    const zone = scrollY / windowHeight;
    if (zone < 1) return 'default';
    if (zone < 1 + capRatio) return 'vellum';
    if (zone < 2 + capRatio) return 'vellum';
    if (zone < 3 + capRatio) return 'default';
    return 'vellum';
  }, [scrollY, windowHeight, location.pathname]);

  const dropdownStyles = useMemo(() => {
    const base = THEMES[currentTheme];
    // Every light page paints through pageSurface, so the open menu is the
    // same color as the page under it, not a second cream.
    if (currentTheme === 'vellum') {
      return {
        ...base,
        bg: pageSurfaceAlpha(location.pathname, 0.98),
      };
    }
    return base;
  }, [currentTheme, location.pathname]);
  const navHeight = isCompact ? '80px' : '100px';

  const { vellumClipPath, goldClipPath } = useMemo(() => {
    const routeTheme = resolveRouteTheme(location.pathname);

    // Simplified landing: hide the vellum layer over the dark video hero, reveal
    // it once scrolled into the light below-the-fold sections.
    if (SIMPLIFIED_LANDING && location.pathname === '/') {
      const overHero = scrollY < windowHeight * 0.85;
      return {
        vellumClipPath: overHero ? 'inset(100% 0 0 0)' : 'inset(0 0 0 0)',
        goldClipPath: 'inset(100% 0 0 0)',
      };
    }

    // Non-homepage: fully reveal the matching layer, hide the others
    if (location.pathname !== '/') {
      return {
        vellumClipPath: routeTheme === 'vellum' ? 'inset(0 0 0 0)' : 'inset(100% 0 0 0)',
        goldClipPath: routeTheme === 'gold' ? 'inset(0 0 0 0)' : 'inset(100% 0 0 0)',
      };
    }

    // Homepage: clip vellum nav layer to strips over light sections only (see currentTheme).
    const getZone = (zoneStart, zoneEnd) => ({
      start: Math.max(0, Math.min(windowHeight, zoneStart - scrollY)),
      end: Math.max(0, Math.min(windowHeight, zoneEnd - scrollY)),
    });
    const h = windowHeight;
    const c = HOMEPAGE_SCROLL_CAPABILITIES_MIN_VH / 100;
    const v1 = getZone((1 + c) * h, (2 + c) * h); // Nonprofit (after hero + scroll-scrub section)
    const v2 = getZone((3 + c) * h, (4 + c) * h); // Platforms (after mission)
    return {
      vellumClipPath: `polygon(0% ${v1.start}px, 100% ${v1.start}px, 100% ${v1.end}px, 0% ${v1.end}px, 0% ${v2.start}px, 100% ${v2.start}px, 100% ${v2.end}px, 0% ${v2.end}px)`,
      goldClipPath: 'inset(100% 0 0 0)',
    };
  }, [scrollY, windowHeight, location.pathname]);

  const isOpen = !!activeDropdown;
  // Phase 5: on the homepage, the nav fades on a gradient as the viewer scrolls toward the
  // map. Start fading at 35% of viewport, fully gone by 60% — well before the map chrome
  // begins assembling (which kicks off around 42% of viewport in Homepage.tsx).
  const homepageNavReleaseProgress =
    location.pathname === '/' && windowHeight > 0 && !SIMPLIFIED_LANDING
      ? Math.min(1, Math.max(0, (scrollY - windowHeight * 0.35) / (windowHeight * 0.25)))
      : 0;
  const navOpacity = isOpen ? 1 : 1 - homepageNavReleaseProgress;
  const navLift = isOpen ? 0 : -Math.round(homepageNavReleaseProgress * 18);
  const navHidden = navOpacity < 0.05;

  // Track previous menu to maintain height during close transition
  const [renderedDropdown, setRenderedDropdown] = useState(null);

  useEffect(() => {
    if (activeDropdown) {
      setRenderedDropdown(activeDropdown);
      return undefined;
    } else {
      const timer = setTimeout(() => setRenderedDropdown(null), 450);
      return () => clearTimeout(timer);
    }
  }, [activeDropdown]);

  const menuToMeasure = activeDropdown || renderedDropdown;
  const guideWhiteNavBar = location.pathname === '/guide';
  const dropdownHeight =
    menuToMeasure === 'platform'
      ? '420px'
      : menuToMeasure === 'solutions'
        ? '400px'
        : menuToMeasure === 'resources'
          ? '510px'
          : '0px';

  const navProps = {
    activeDropdown,
    onMouseEnter: handleMouseEnter,
    onMouseLeave: handleMouseLeave,
    user,
    isCompact,
    onMenuToggle: handleMenuToggle,
    personaCta: effectivePersonaCta,
  };

  return (
    <>
      <nav
        style={{
          position: 'fixed',
          top: topOffset,
          left: 0,
          right: 0,
          height: navHeight,
          zIndex: 100000,
          pointerEvents: 'none',
          opacity: revealed ? navOpacity : 0,
          transform: revealed ? `translateY(${navLift}px)` : 'translateY(-15px)',
          transition: revealed
            ? 'opacity 0.35s ease, transform 0.35s ease'
            : 'opacity 900ms cubic-bezier(0.16, 1, 0.3, 1), transform 900ms cubic-bezier(0.16, 1, 0.3, 1)',
          visibility: navHidden && revealed ? 'hidden' : 'visible',
        }}
      >
        {/* BASE LAYER: DARK */}
        {/* A page with its own surface paints that color here, so no dark edge seams through. */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            background:
              surfaceNameFor(location.pathname) !== 'vellum'
                ? pageSurface(location.pathname)
                : isOpen
                  ? 'rgba(10, 10, 10, 0.98)'
                  : location.pathname === '/'
                    ? landingOverHero
                      ? 'linear-gradient(to bottom, rgba(0, 0, 0, 0.55) 0%, rgba(0, 0, 0, 0) 100%)'
                      : 'linear-gradient(to bottom, rgba(5, 11, 29, 0.18) 0%, rgba(5, 11, 29, 0) 100%)'
                    : 'rgba(0, 0, 0, 0.5)',
            backdropFilter:
              surfaceNameFor(location.pathname) !== 'vellum'
                ? 'none'
                : isOpen || location.pathname !== '/'
                  ? 'blur(12px)'
                  : 'none',
            display: 'flex',
            alignItems: 'center',
            pointerEvents: 'auto',
            transition: 'background 0.4s ease',
            height: navHeight,
          }}
        >
          <NavContent color="#fff" logoPath="/images/mind-light-mark-white.png" {...navProps} />
        </div>

        {/* VELLUM REVEAL LAYER */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '100vh',
            clipPath: vellumClipPath,
            pointerEvents: 'none',
            willChange: 'clip-path',
          }}
        >
          <div
            style={{
              height: navHeight,
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              background: guideWhiteNavBar
                ? isOpen
                  ? 'rgba(255, 255, 255, 0.98)'
                  : '#FFFFFF'
                : SIMPLIFIED_LANDING && location.pathname === '/'
                  ? isOpen
                    ? 'rgba(245, 245, 240, 0.98)'
                    : // Simplified landing: let the 3D sky run under the nav; a soft
                      // top fade keeps the links and logo legible.
                      'linear-gradient(180deg, rgba(248,244,234,0.82) 0%, rgba(248,244,234,0.35) 62%, rgba(248,244,234,0) 100%)'
                  : isOpen
                    ? pageSurfaceAlpha(location.pathname, 0.98)
                    : pageSurface(location.pathname),
              pointerEvents: 'auto',
              transition: 'background 0.4s ease',
            }}
          >
            <NavContent color="#000" logoPath="/images/mind-light-mark-black.png" {...navProps} />
          </div>
        </div>

        {/* GOLD REVEAL LAYER */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '100vh',
            clipPath: goldClipPath,
            pointerEvents: 'none',
            willChange: 'clip-path',
          }}
        >
          <div
            style={{
              height: '100px',
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              background: isOpen ? 'rgba(212, 175, 55, 0.98)' : '#D4AF37',
              pointerEvents: 'auto',
              transition: 'background 0.4s ease',
            }}
          >
            <NavContent color="#000" logoPath="/images/mind-light-mark-black.png" {...navProps} />
          </div>
        </div>
      </nav>

      {/* APPLE-STYLE DROPDOWN — desktop only */}
      {!isCompact && (
        <DesktopDropdown
          isOpen={isOpen}
          dropdownHeight={dropdownHeight}
          dropdownStyles={dropdownStyles}
          currentTheme={currentTheme}
          activeDropdown={activeDropdown}
          renderedDropdown={renderedDropdown}
          dashboardUrl={dashboardUrl}
          showDashboardLink={showDashboardLink}
          userCapabilities={profile?.capabilities || []}
          setActiveDropdown={setActiveDropdown}
          closeTimeoutRef={closeTimeoutRef}
          handleMouseLeave={handleMouseLeave}
        />
      )}

      <MobileNavMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        user={user}
        personaCta={effectivePersonaCta}
      />
    </>
  );
};

export default Navbar;
