import React from 'react';
import { Link } from 'react-router';
import { getPermittedFooter, resolveNavTo } from '@/config/navigation';
import { useAuth, useUserRole } from '@contexts/AuthContext';
import { dashboardPathFor } from '@lib/dashboardPathFor';

// Warm paper (creme) that continues the landing's paper wash, with a soft sea
// band at the very top so the ocean layer above dissolves into the footer
// instead of hard-cutting. Ink + gold on creme; brand mark + wordmark lockup.
const CREME = '#F4EEE1';
const INK = 'rgba(38, 33, 24, 0.62)';
const INK_STRONG = 'rgba(28, 24, 17, 0.92)';
const GOLD = '#82640F';

const InstagramIcon = () => (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

const YouTubeIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
    />
  </svg>
);

const XIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const LinkedInIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
  </svg>
);

const SOCIAL_LINKS = [
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/mindlight_films/',
    icon: InstagramIcon,
  },
  {
    name: 'YouTube',
    href: 'https://www.youtube.com/@mindlightfilms',
    icon: YouTubeIcon,
  },
  {
    name: 'X',
    href: 'https://x.com/mindlight_films',
    icon: XIcon,
  },
  {
    name: 'LinkedIn',
    href: 'https://www.linkedin.com/company/mind-light-films/',
    icon: LinkedInIcon,
  },
];

const resolveDashboardUrl = (profile) => {
  const workspaceAccess = profile?.workspaceAccess || null;
  if (
    workspaceAccess?.accessState === 'active_admin' ||
    workspaceAccess?.accessState === 'active_member'
  ) {
    return workspaceAccess?.nonprofitId
      ? dashboardPathFor(workspaceAccess.nonprofitId)
      : '/dashboard';
  }
  return profile?.nonprofit_id ? dashboardPathFor(profile.nonprofit_id) : '/dashboard';
};

const Footer = () => {
  const { profile } = useAuth();
  const { isNonprofitAdmin } = useUserRole();
  const dashboardUrl = resolveDashboardUrl(profile);
  const permittedFooter = getPermittedFooter(profile?.capabilities || [], isNonprofitAdmin);

  const linkStyle: React.CSSProperties = {
    color: INK,
    textDecoration: 'none',
    fontSize: '0.8rem',
    fontWeight: 500,
    transition: 'color 0.2s ease',
    display: 'block',
    marginBottom: '0.85rem',
    lineHeight: 1.4,
  };

  const columnTitle: React.CSSProperties = {
    color: GOLD,
    marginBottom: '1.8rem',
    textTransform: 'uppercase',
    letterSpacing: '0.18em',
    fontSize: '0.65rem',
    fontWeight: 800,
  };

  const renderFooterLink = (item) => {
    const style: React.CSSProperties = item.accent
      ? { ...linkStyle, color: GOLD, fontWeight: 800 }
      : linkStyle;
    const hover = (e, on: boolean) => {
      (e.currentTarget as HTMLElement).style.color = on ? INK_STRONG : item.accent ? GOLD : INK;
    };
    if (item.href) {
      return (
        <a
          key={item.label}
          href={item.href}
          style={style}
          onMouseEnter={(e) => hover(e, true)}
          onMouseLeave={(e) => hover(e, false)}
        >
          {item.label}
        </a>
      );
    }
    const to = resolveNavTo(item, { isNonprofitAdmin, dashboardUrl }) as string;
    return (
      <Link
        key={item.label}
        to={to}
        target={item.target}
        rel={item.rel}
        style={style}
        onMouseEnter={(e) => hover(e, true)}
        onMouseLeave={(e) => hover(e, false)}
      >
        {item.label}
      </Link>
    );
  };

  return (
    <footer
      style={{
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: '100%',
        overflowX: 'clip',
        // Soft sea horizon at the top melts into warm creme (the ocean fading away).
        background: `linear-gradient(180deg, #BFD1D7 0%, #DCD8CB 7%, ${CREME} 18%, ${CREME} 100%)`,
        color: INK,
        padding: 'clamp(3.5rem, 6vw, 6.5rem) clamp(1rem, 4vw, 2rem) clamp(2rem, 3vw, 3rem)',
        marginTop: 'auto',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div style={{ maxWidth: '1200px', margin: '0 auto', width: '100%', minWidth: 0 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 10.5rem), 1fr))',
            gap: 'clamp(1.25rem, 3vw, 3rem)',
            marginBottom: 'clamp(2.5rem, 5vw, 5rem)',
          }}
        >
          {permittedFooter.map((column) => (
            <div key={column.title} style={{ minWidth: 0, overflowWrap: 'break-word' }}>
              <h4 style={columnTitle}>{column.title}</h4>
              {column.items.map(renderFooterLink)}
            </div>
          ))}
        </div>

        <div
          style={{
            borderTop: '1px solid rgba(28, 24, 17, 0.1)',
            paddingTop: 'clamp(1.5rem, 3vw, 2.5rem)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1.25rem',
              width: '100%',
              minWidth: 0,
            }}
          >
            {/* Brand logo */}
            <div style={{ minWidth: 0, flex: '1 1 12rem' }}>
              <Link
                to="/"
                aria-label="Mind Light"
                style={{
                  display: 'inline-block',
                  textDecoration: 'none',
                  marginBottom: '0.4rem',
                }}
              >
                <img
                  src="/images/mind-light-logo.svg"
                  alt="Mind Light"
                  style={{
                    height: '42px',
                    width: 'auto',
                    display: 'block',
                  }}
                />
              </Link>
              <p
                style={{
                  fontSize: 'clamp(0.58rem, 1.4vw, 0.72rem)',
                  fontWeight: 800,
                  color: '#6B6455',
                  margin: 0,
                  marginTop: '0.4rem',
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  fontFamily: '"Manrope", sans-serif',
                  lineHeight: 1.35,
                  whiteSpace: 'normal',
                  overflowWrap: 'break-word',
                }}
              >
                &copy; {new Date().getFullYear()} Mind Light, PBC. All rights reserved.
              </p>
            </div>

            {/* Socials */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '1.15rem',
                marginLeft: 'auto',
                flexShrink: 0,
              }}
            >
              {SOCIAL_LINKS.map((social) => {
                const Icon = social.icon;
                return (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.name}
                    style={{
                      color: '#1C1811',
                      opacity: 0.6,
                      transition: 'opacity 0.2s ease, transform 0.2s ease, color 0.2s ease',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textDecoration: 'none',
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.opacity = '1';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.opacity = '0.6';
                    }}
                  >
                    <Icon />
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
