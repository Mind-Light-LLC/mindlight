/**
 * NavAuthActions: the navbar right-side auth cluster (desktop).
 *
 * Signed-in chrome renders a single "Open dashboard" menu button that toggles
 * a dropdown with Open dashboard (persona-resolved href or /dashboard),
 * My billing (/billing), and Log out (escapeSignOut). Even when personaCta is
 * null or loading, a signed-in user always gets the menu button so My billing
 * and Log out remain reachable when the workspace fails to open.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { signOutAuth } from '@api/domains/auth';
import type { PersonaCta } from '@lib/auth/personaNavigation';

export async function escapeSignOut(): Promise<void> {
  try {
    await signOutAuth();
  } catch {
    /* local session clear below always runs */
  }
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('sb-')) localStorage.removeItem(k);
    }
  } catch {
    /* blocked storage still redirects */
  }
  window.location.assign('/');
}

export function resolvePersonaPillTarget(
  personaCta: PersonaCta | null | undefined,
): { href: string; label: string } | null {
  if (!personaCta || personaCta.primaryAction !== 'link' || !personaCta.primaryHref) return null;
  return {
    href: personaCta.primaryHref,
    label: personaCta.primaryCompactLabel ?? personaCta.primaryLabel,
  };
}

const supportsNativeFocusGroup = (): boolean =>
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;

function withAlpha(color: string, alpha: number): string {
  const hex = color.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(hex)?.[1];
  const full = short ? short.replace(/./g, '$&$&') : /^#([0-9a-f]{6})$/i.exec(hex)?.[1];
  if (full) {
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  const rgb = /^rgb\(([^)]+)\)$/i.exec(hex);
  return rgb ? `rgba(${rgb[1]}, ${alpha})` : color;
}

const MENU_ITEM_SELECTOR = 'a[href], button:not(:disabled)';

function moveRovingFocus(group: HTMLDivElement | null, key: string): void {
  const items = Array.from(group?.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR) ?? []);
  if (items.length === 0) return;
  const idx = items.indexOf(document.activeElement as HTMLElement);
  let next = 0;
  if (key === 'End') next = items.length - 1;
  else if (key === 'ArrowDown') next = idx < 0 ? 0 : (idx + 1) % items.length;
  else if (key === 'ArrowUp') next = idx <= 0 ? items.length - 1 : idx - 1;
  items[next]?.focus({ preventScroll: true });
}

const ICON_PATHS = {
  dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  billing: 'M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  chevron: 'm6 9 6 6 6-6',
};

const ICON_SVG: React.SVGProps<SVGSVGElement> = {
  width: 15,
  height: 15,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  'aria-hidden': true,
};

const renderSlotIcon = (kind: keyof typeof ICON_PATHS) => (
  <span aria-hidden="true" style={{ width: 18, flex: 'none', display: 'inline-flex' }}>
    <svg {...ICON_SVG}>
      <path d={ICON_PATHS[kind]} />
    </svg>
  </span>
);

interface NavAuthActionsProps {
  user: unknown;
  personaCta: PersonaCta | null;
  hoveredItem?: string | null;
  onHoverChange?: (id: string | null) => void;
  color?: string;
}

const NavAuthActions = (props: NavAuthActionsProps) => {
  const { user, personaCta, hoveredItem, onHoverChange, color = '#fff' } = props;
  const [open, setOpen] = useState(false);
  const [hoverPill, setHoverPill] = useState<'dash' | 'login' | null>(null);

  const triggerId = useId();
  const menuId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const focusFirstOnOpenRef = useRef(false);

  const hasFocusGroup = supportsNativeFocusGroup();
  const dashboardHref = resolvePersonaPillTarget(personaCta)?.href ?? '/dashboard';
  const trimmed = color.trim().toLowerCase();
  const isLight = trimmed.startsWith('#0') || trimmed === 'black';
  const fg = isLight ? '#09090b' : '#f4f4f5';
  const hoverBg = isLight ? 'rgba(24, 24, 27, 0.06)' : 'rgba(212, 175, 55, 0.15)';
  const menuBorder = isLight ? 'rgba(9, 9, 11, 0.14)' : 'rgba(244, 244, 245, 0.16)';
  const divider = isLight ? 'rgba(9, 9, 11, 0.1)' : 'rgba(244, 244, 245, 0.12)';
  const shadow = isLight ? '0 14px 36px rgba(9, 9, 11, 0.16)' : '0 16px 40px rgba(0, 0, 0, 0.44)';
  const paintBg = (bg: string) => (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.background = bg;
  };
  const hoverDash = (on: boolean) => () => {
    setHoverPill(on ? 'dash' : null);
    onHoverChange?.(on ? 'dashboard' : null);
  };
  const onLogout = () => {
    setOpen(false);
    void escapeSignOut();
  };

  useEffect(() => {
    if (!user) {
      setOpen(false);
      return undefined;
    }
    if (!open) return undefined;
    if (focusFirstOnOpenRef.current) {
      focusFirstOnOpenRef.current = false;
      groupRef.current?.querySelector<HTMLElement>(MENU_ITEM_SELECTOR)?.focus();
    }
    const close = (e: Event) => {
      if (e.target && wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const events = ['pointerdown', 'mousedown', 'focusin'] as const;
    events.forEach((ev) => document.addEventListener(ev, close));
    return () => events.forEach((ev) => document.removeEventListener(ev, close));
  }, [open, user]);

  const authBoxStyle = (active: boolean, dimmed: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    minHeight: '44px',
    padding: '0.45rem 0.95rem',
    borderRadius: '9px',
    border: `1px solid ${active ? 'rgba(212, 175, 55, 0.9)' : withAlpha(color, 0.32)}`,
    background: active ? 'rgba(212, 175, 55, 0.12)' : 'transparent',
    color,
    fontFamily: '"Manrope", sans-serif',
    fontWeight: 600,
    fontSize: '0.85rem',
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    textDecoration: 'none',
    cursor: 'pointer',
    opacity: dimmed ? 0.55 : 1,
    transition: 'background 0.2s ease, border-color 0.2s ease, opacity 0.15s ease',
  });

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open && e.key === 'ArrowDown') {
        groupRef.current?.querySelector<HTMLElement>(MENU_ITEM_SELECTOR)?.focus();
      } else {
        focusFirstOnOpenRef.current = !open;
        setOpen(!open);
      }
    } else if ((e.key === 'Escape' || e.key === 'Tab') && open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
      setOpen(false);
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const rove =
      e.key === 'Home' ||
      e.key === 'End' ||
      (!hasFocusGroup && (e.key === 'ArrowDown' || e.key === 'ArrowUp'));
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if (rove) {
      e.preventDefault();
      moveRovingFocus(groupRef.current, e.key);
    }
  };

  const itemProps = {
    role: hasFocusGroup ? undefined : ('menuitem' as const),
    tabIndex: hasFocusGroup ? undefined : -1,
    onMouseEnter: paintBg(hoverBg),
    onMouseLeave: paintBg('transparent'),
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      width: '100%',
      minHeight: 40,
      padding: '8px 12px',
      borderRadius: 8,
      border: 0,
      background: 'transparent',
      color: fg,
      fontFamily: 'inherit',
      fontSize: '0.85rem',
      fontWeight: 600,
      textDecoration: 'none',
      cursor: 'pointer',
    } satisfies React.CSSProperties,
  };
  const dimDash = Boolean(hoveredItem && hoveredItem !== 'dashboard' && !open);

  return (
    <div
      style={{ display: 'flex', justifyContent: 'flex-end', gap: '1.5rem', alignItems: 'center' }}
    >
      {user ? (
        <div
          ref={wrapperRef}
          style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
        >
          <button
            ref={triggerRef}
            id={triggerId}
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((prev) => !prev)}
            onKeyDown={handleTriggerKeyDown}
            onKeyUp={(e) => e.key === ' ' && e.preventDefault()}
            onMouseEnter={hoverDash(true)}
            onMouseLeave={hoverDash(false)}
            style={authBoxStyle(open || hoverPill === 'dash', dimDash)}
          >
            <span>Open dashboard</span>
            <svg
              {...ICON_SVG}
              width={14}
              height={14}
              style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'rotate(0deg)' }}
            >
              <path d={ICON_PATHS.chevron} />
            </svg>
          </button>

          {open ? (
            <div
              id={menuId}
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                insetInlineEnd: 0,
                minWidth: 208,
                maxWidth: 'calc(100vw - 24px)',
                padding: 6,
                borderRadius: 12,
                background: isLight ? '#ffffff' : 'rgba(19, 20, 26, 0.98)',
                color: fg,
                fontFamily: '"Manrope", sans-serif',
                border: `1px solid ${menuBorder}`,
                boxShadow: shadow,
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                zIndex: 100002,
              }}
            >
              <div
                ref={groupRef}
                {...({ focusgroup: 'menu nomemory' } as Record<string, string>)}
                aria-labelledby={triggerId}
                role={hasFocusGroup ? undefined : 'menu'}
                onKeyDown={handleMenuKeyDown}
                style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
              >
                <Link
                  to={dashboardHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  {...itemProps}
                >
                  {renderSlotIcon('dashboard')}
                  <span>Open dashboard</span>
                </Link>
                <Link to="/billing" onClick={() => setOpen(false)} {...itemProps}>
                  {renderSlotIcon('billing')}
                  <span>My billing</span>
                </Link>
                <hr style={{ border: 0, borderTop: `1px solid ${divider}`, margin: '4px 6px' }} />
                <button type="button" onClick={onLogout} {...itemProps}>
                  {renderSlotIcon('logout')}
                  <span>Log out</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <Link
          to="/login"
          className="ml-nav-intro ml-nav-intro--cta"
          onMouseEnter={() => setHoverPill('login')}
          onMouseLeave={() => setHoverPill(null)}
          style={authBoxStyle(hoverPill === 'login', false)}
        >
          Try it
        </Link>
      )}
    </div>
  );
};

export default NavAuthActions;
