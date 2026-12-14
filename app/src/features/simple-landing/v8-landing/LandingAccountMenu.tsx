import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { escapeSignOut } from '@components/ui/layout/navbar/NavAuthActions';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import shellStyles from './landingShell.module.css';
import type { NavSurfaceTone } from './useHomepageScrollChoreography';

interface LandingProfileShape {
  user_type?: string | null;
  nonprofit_id?: string | null;
  account_intent?: string | null;
  workspaceAccess?: {
    accessState?: string;
    nonprofitId?: string | null;
    identityType?: string;
  } | null;
}

const DASHBOARD_TYPES = new Set([
  'nonprofit_admin',
  'nonprofit_member',
  'staff',
  'admin',
  'platform_admin',
]);

function resolveLandingDashboardHref(
  profile: LandingProfileShape | null | undefined,
  profileLoading: boolean,
): string {
  if (profileLoading && !profile) return '/dashboard';
  const ws = profile?.workspaceAccess ?? null;
  if ((ws?.accessState === 'active_admin' || ws?.accessState === 'active_member') && ws.nonprofitId)
    return `/dashboard/${encodeURIComponent(ws.nonprofitId)}`;
  if (
    DASHBOARD_TYPES.has(ws?.identityType || profile?.user_type || 'donor') &&
    profile?.nonprofit_id
  )
    return `/dashboard/${encodeURIComponent(profile.nonprofit_id)}`;
  if (profile?.user_type !== 'platform_admin' && profile?.account_intent === 'funder')
    return '/funder';
  return '/dashboard';
}

export interface LandingAccountMenuProps {
  navTone: NavSurfaceTone;
}

type MenuIconKind = 'dashboard' | 'billing' | 'logout';

const ICON_SLOT_STYLE: React.CSSProperties = {
  width: 18,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const ICON_PATHS: Record<MenuIconKind | 'chevron', string> = {
  dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  billing: 'M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  chevron: 'm6 9 6 6 6-6',
};

function renderIcon(kind: MenuIconKind | 'chevron', size = 15, style?: React.CSSProperties) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      <path d={ICON_PATHS[kind]} />
    </svg>
  );
}

function supportsNativeFocusGroup(): boolean {
  return typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;
}

export async function signOutFromLandingMenu(): Promise<void> {
  await escapeSignOut();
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

export function LandingAccountMenu({ navTone }: LandingAccountMenuProps): JSX.Element {
  const { user } = useAuth() as { user: { id?: string } | null };
  const { profile, profileLoading } = useProfile();
  const [open, setOpen] = useState(false);

  const triggerId = useId();
  const menuId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const focusFirstOnOpenRef = useRef(false);

  const hasFocusGroup = supportsNativeFocusGroup();
  const isLight = navTone === 'morning' || navTone === 'white';
  const fg = isLight ? '#09090b' : '#f4f4f5';
  const hoverBg = isLight ? 'rgba(24, 24, 27, 0.06)' : 'rgba(235, 201, 105, 0.15)';
  const paintBg = (bg: string) => (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.background = bg;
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

  if (!user) {
    return (
      <Link to="/login" data-testid="landing-workspace-cta" className={shellStyles.navLoginLink}>
        Log in
      </Link>
    );
  }

  const dashboardHref = resolveLandingDashboardHref(
    profile as LandingProfileShape | null | undefined,
    profileLoading,
  );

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
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if (
      e.key === 'Home' ||
      e.key === 'End' ||
      (!hasFocusGroup && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))
    ) {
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
      borderRadius: 9,
      border: 0,
      background: 'transparent',
      color: fg,
      fontFamily: 'inherit',
      fontSize: '13px',
      fontWeight: 600,
      textDecoration: 'none',
      textAlign: 'left',
      cursor: 'pointer',
    } satisfies React.CSSProperties,
  };

  const navLinks: ReadonlyArray<{
    id: MenuIconKind;
    label: string;
    to: string;
    newTab?: boolean;
  }> = [
    { id: 'dashboard', label: 'Open dashboard', to: dashboardHref, newTab: true },
    { id: 'billing', label: 'My billing', to: '/billing' },
  ];

  return (
    <div
      ref={wrapperRef}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        data-testid="landing-workspace-cta"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className={shellStyles.navLoginLink}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        onKeyUp={(e) => e.key === ' ' && e.preventDefault()}
        style={{
          background: open
            ? isLight
              ? 'rgba(24, 24, 27, 0.07)'
              : 'rgba(255, 255, 255, 0.12)'
            : 'transparent',
          cursor: 'pointer',
          fontFamily: 'inherit',
          gap: 6,
        }}
      >
        <span>Open dashboard</span>
        {renderIcon('chevron', 14, {
          flexShrink: 0,
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
        })}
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
            borderRadius: 14,
            background: isLight ? '#ffffff' : 'rgba(19, 20, 26, 0.98)',
            color: fg,
            border: `1px solid ${isLight ? 'rgba(9, 9, 11, 0.14)' : 'rgba(244, 244, 245, 0.16)'}`,
            boxShadow: isLight
              ? '0 14px 36px rgba(9, 9, 11, 0.14)'
              : '0 16px 40px rgba(0, 0, 0, 0.42)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            zIndex: 60,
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
            {navLinks.map(({ id, label, to, newTab }) => (
              <Link
                key={id}
                to={to}
                target={newTab ? '_blank' : undefined}
                rel={newTab ? 'noopener noreferrer' : undefined}
                onClick={() => setOpen(false)}
                {...itemProps}
              >
                <span aria-hidden="true" style={ICON_SLOT_STYLE}>
                  {renderIcon(id)}
                </span>
                <span>{label}</span>
              </Link>
            ))}
            <hr
              style={{
                border: 0,
                borderTop: `1px solid ${isLight ? 'rgba(9, 9, 11, 0.1)' : 'rgba(244, 244, 245, 0.12)'}`,
                margin: '4px 6px',
              }}
            />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void signOutFromLandingMenu();
              }}
              {...itemProps}
            >
              <span aria-hidden="true" style={ICON_SLOT_STYLE}>
                {renderIcon('logout')}
              </span>
              <span>Log out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
