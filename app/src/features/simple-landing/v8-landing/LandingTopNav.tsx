import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { MindLightWordmark } from './MindLightWordmark';
import shellStyles from './landingShell.module.css';
import { scrollToLandingSection } from './scrollHelpers';
import { SOLUTION_NAV_LIST } from './solutionLandingPageData';
import type { NavSurfaceTone } from './useHomepageScrollChoreography';

/* eslint-disable no-restricted-syntax -- code-split account menu out of SimpleNonprofitLanding chunk */
const LazyLandingAccountMenu = React.lazy(() =>
  import('./LandingAccountMenu').then((m) => ({ default: m.LandingAccountMenu })),
);
/* eslint-enable no-restricted-syntax */

export interface LandingTopNavProps {
  navTone: NavSurfaceTone;
  reducedMotion: boolean;
  onOpenSchedule: () => void;
  onPrefetchSchedule?: () => void;
}

const NAV_ITEMS_AFTER_SOLUTIONS: ReadonlyArray<{ href: string; label: string }> = [
  { href: '#sec-use-cases', label: 'Use Cases' },
  { href: '#sec-security', label: 'Security' },
  { href: '#sec-pricing', label: 'Pricing' },
];

function resolveNavStyle(tone: NavSurfaceTone): React.CSSProperties {
  if (tone === 'closing' || tone === 'evening') {
    return {
      background: tone === 'closing' ? 'rgba(24, 26, 34, 0.96)' : 'rgba(19, 20, 26, 0.96)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      color: '#f4f4f5',
      ['--nav-login-border' as string]: 'rgba(244, 244, 245, 0.3)',
      ['--nav-active-bg' as string]: 'rgba(235, 201, 105, 0.16)',
      ['--nav-active-bar' as string]: '#ebc969',
    };
  }
  if (tone === 'white' || tone === 'morning') {
    return {
      background: 'transparent',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      color: '#161411',
      ['--nav-login-border' as string]: 'rgba(22, 20, 17, 0.22)',
      ['--nav-active-bg' as string]: 'rgba(22, 20, 17, 0.05)',
      ['--nav-active-bar' as string]: '#161411',
      ['--nav-cta-bg' as string]: '#161411',
      ['--nav-cta-ink' as string]: '#fcfbf8',
    };
  }
  return {
    background:
      'linear-gradient(180deg, rgba(8, 10, 14, 0.66) 0%, rgba(8, 10, 14, 0.28) 58%, rgba(8, 10, 14, 0) 100%)',
    backdropFilter: 'none',
    WebkitBackdropFilter: 'none',
    color: '#f8f7f4',
    ['--nav-login-border' as string]: 'rgba(248, 247, 244, 0.42)',
    ['--nav-active-bg' as string]: 'rgba(255, 255, 255, 0.14)',
    ['--nav-active-bar' as string]: '#ebc969',
  };
}

export function LandingTopNav({
  navTone,
  reducedMotion,
  onOpenSchedule,
  onPrefetchSchedule,
}: LandingTopNavProps): JSX.Element {
  const showWhiteMark = navTone !== 'morning' && navTone !== 'white';
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === '/';
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchPointerRef = useRef(false);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeSolutions = useCallback(() => {
    clearCloseTimer();
    pinnedRef.current = false;
    setSolutionsOpen(false);
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  useEffect(() => {
    closeSolutions();
  }, [location.pathname, closeSolutions]);

  useEffect(() => {
    if (!solutionsOpen) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        closeSolutions();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSolutions();
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [solutionsOpen, closeSolutions]);

  const handleSectionLink = (href: string) =>
    isHome ? scrollToLandingSection(href, reducedMotion) : navigate(`/${href}`);

  return (
    <header className={shellStyles.topHeader}>
      <div
        id="site-nav"
        data-nav-tone={navTone}
        className={shellStyles.siteNav}
        style={resolveNavStyle(navTone)}
      >
        <div className={shellStyles.navInner} style={{ position: 'relative' }}>
          <div
            style={{
              flex: '0 0 auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
            }}
          >
            <button
              type="button"
              aria-label={isHome ? 'Scroll to top' : 'Go to home'}
              className={shellStyles.logoBtn}
              style={{ gap: 0, padding: '4px 6px', color: 'inherit' }}
              onClick={() =>
                isHome ? scrollToLandingSection('#sec-hero', reducedMotion) : navigate('/')
              }
            >
              <img
                src={
                  showWhiteMark
                    ? '/images/mind-light-mark-white.png'
                    : '/images/mind-light-mark-black.png'
                }
                alt="Mind Light"
                className={shellStyles.logoImg}
                style={{ width: 56, height: 56, marginLeft: -10, marginRight: -10 }}
              />
              <MindLightWordmark height={28} style={{ marginTop: -0.5 }} />
            </button>
          </div>

          <nav
            aria-label="Main navigation"
            className={shellStyles.topSpyNav}
            style={{
              position: 'absolute',
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '2px 0',
              borderRadius: 0,
              border: 'none',
              background: 'transparent',
            }}
          >
            <a href="#sec-top" className={shellStyles.srOnly} tabIndex={-1}>
              Overview
            </a>
            <a
              href="#sec-community-workspace"
              data-nav-spy="#sec-community-workspace"
              className={shellStyles.topNavLink}
              onClick={(e) => {
                e.preventDefault();
                handleSectionLink('#sec-community-workspace');
              }}
            >
              Network
            </a>

            <div
              ref={dropdownRef}
              className={shellStyles.solutionsMenuWrap}
              onPointerDown={(e) => {
                touchPointerRef.current = e.pointerType === 'touch';
              }}
              onMouseEnter={() => {
                if (touchPointerRef.current) return;
                clearCloseTimer();
                setSolutionsOpen(true);
              }}
              onMouseLeave={() => {
                clearCloseTimer();
                if (!pinnedRef.current) {
                  closeTimerRef.current = setTimeout(() => setSolutionsOpen(false), 180);
                }
              }}
              onBlur={(e) => {
                if (e.relatedTarget && !dropdownRef.current?.contains(e.relatedTarget as Node)) {
                  closeSolutions();
                }
              }}
            >
              <button
                type="button"
                className={shellStyles.topNavLink}
                aria-expanded={solutionsOpen}
                aria-controls="nav-solutions-menu"
                aria-haspopup="menu"
                onClick={() => {
                  clearCloseTimer();
                  touchPointerRef.current = false;
                  if (solutionsOpen && pinnedRef.current) closeSolutions();
                  else {
                    pinnedRef.current = true;
                    setSolutionsOpen(true);
                  }
                }}
                data-testid="nav-solutions-trigger"
              >
                <span>Solutions</span>
                <ChevronDown
                  size={13}
                  style={{
                    marginLeft: 4,
                    transform: solutionsOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 160ms ease',
                  }}
                  aria-hidden="true"
                />
              </button>

              {solutionsOpen ? (
                <div
                  id="nav-solutions-menu"
                  className={shellStyles.solutionsDropdown}
                  role="menu"
                  data-testid="nav-solutions-dropdown"
                >
                  {SOLUTION_NAV_LIST.map((item) => (
                    <Link
                      key={item.slug}
                      to={`/solutions/${item.slug}`}
                      role="menuitem"
                      className={shellStyles.solutionsDropdownItem}
                      onClick={closeSolutions}
                    >
                      <span className={shellStyles.solutionsItemTitle}>{item.navTitle}</span>
                      <span className={shellStyles.solutionsItemSub}>{item.navSub}</span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            {NAV_ITEMS_AFTER_SOLUTIONS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                data-nav-spy={item.href}
                className={shellStyles.topNavLink}
                onClick={(e) => {
                  e.preventDefault();
                  handleSectionLink(item.href);
                }}
              >
                {item.label}
              </a>
            ))}
            <Link to="/docs" className={shellStyles.topNavLink} data-testid="nav-docs-link">
              Docs
            </Link>
          </nav>

          <div
            className={shellStyles.navActions}
            style={{ flex: '0 0 auto', justifyContent: 'flex-end' }}
          >
            <Suspense
              fallback={
                <Link
                  to="/login"
                  data-testid="landing-workspace-cta"
                  className={shellStyles.navLoginLink}
                >
                  Log in
                </Link>
              }
            >
              <LazyLandingAccountMenu navTone={navTone} />
            </Suspense>
            <button
              type="button"
              onPointerEnter={onPrefetchSchedule}
              onFocus={onPrefetchSchedule}
              onClick={onOpenSchedule}
              className={shellStyles.navMeetBtn}
            >
              Schedule a meeting
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
