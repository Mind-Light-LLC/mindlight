import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { CalendarClock, CreditCard, Heart, Home, Receipt, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import WorkspaceContextSwitcher from '@components/ui/WorkspaceContextSwitcher';
import type { WorkspaceContextEntry } from '@lib/workspaceContexts';

/**
 * Donor workspace shell at /giving: dark surface under the global navbar,
 * left sidebar (context switcher on top, six tab links) that collapses to a
 * horizontal scrollable tab bar below 768px. The active context owns these
 * tabs; nothing here overlays any other workspace.
 */
export interface GivingWorkspaceLayoutProps {
  activeContextId: string;
  contexts: WorkspaceContextEntry[];
  createOrJoinHref: string;
  onNavigate: (href: string) => void;
}

const TABS: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }> = [
  { to: '/giving', label: 'Home', icon: Home, end: true },
  { to: '/giving/donations', label: 'Donations', icon: Receipt },
  { to: '/giving/impact', label: 'Impact', icon: Sparkles },
  { to: '/giving/saved', label: 'Saved', icon: Heart },
  { to: '/giving/volunteering', label: 'Volunteering', icon: CalendarClock },
  { to: '/giving/payment-methods', label: 'Payment methods', icon: CreditCard },
];

const NARROW_QUERY = '(max-width: 767px)';

function useIsNarrow(): boolean {
  const [isNarrow, setIsNarrow] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(NARROW_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(NARROW_QUERY);
    const onChange = (event: MediaQueryListEvent) => setIsNarrow(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return isNarrow;
}

const tabStyle = (active: boolean, isNarrow: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '0.7rem',
  minHeight: '44px',
  padding: isNarrow ? '0.6rem 0.9rem' : '0.65rem 0.9rem',
  borderRadius: '12px',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  background: active ? 'rgba(212, 175, 55, 0.15)' : 'transparent',
  border: active ? '1px solid rgba(212, 175, 55, 0.25)' : '1px solid transparent',
  color: active ? '#D4AF37' : '#999',
  fontFamily: 'Manrope, sans-serif',
  fontSize: '0.74rem',
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '0.07em',
  transition: 'color 0.2s ease, background 0.2s ease',
});

const GivingWorkspaceLayout = ({
  activeContextId,
  contexts,
  createOrJoinHref,
  onNavigate,
}: GivingWorkspaceLayoutProps) => {
  const isNarrow = useIsNarrow();

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#050508',
        color: '#F5EFE0',
        fontFamily: 'Manrope, sans-serif',
      }}
    >
      <div
        style={{
          maxWidth: '1160px',
          margin: '0 auto',
          padding: isNarrow ? '6.5rem 1rem 3rem' : '7.5rem 1.5rem 4rem',
          display: 'flex',
          flexDirection: isNarrow ? 'column' : 'row',
          gap: isNarrow ? '1.25rem' : '2.5rem',
          alignItems: 'flex-start',
        }}
      >
        <aside
          style={{
            width: isNarrow ? '100%' : '240px',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            position: isNarrow ? 'static' : 'sticky',
            top: isNarrow ? undefined : '6.5rem',
          }}
        >
          <WorkspaceContextSwitcher
            activeContextId={activeContextId}
            contexts={contexts}
            createOrJoinHref={createOrJoinHref}
            onNavigate={onNavigate}
          />

          <nav
            aria-label="Giving workspace"
            style={{
              display: 'flex',
              flexDirection: isNarrow ? 'row' : 'column',
              gap: '0.35rem',
              overflowX: isNarrow ? 'auto' : 'visible',
              paddingBottom: isNarrow ? '0.25rem' : 0,
            }}
          >
            {TABS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                style={({ isActive }) => tabStyle(isActive, isNarrow)}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main style={{ flex: 1, minWidth: 0, width: '100%' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default GivingWorkspaceLayout;
