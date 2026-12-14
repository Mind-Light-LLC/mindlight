import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router';
import { ChevronRight, User, X } from 'lucide-react';
import { NAV_TOP_LINKS, NAV_TOP_DROPDOWN_CHILDREN } from '@/config/navigation';
import type { PersonaCta } from '@lib/auth/personaNavigation';
import { escapeSignOut, resolvePersonaPillTarget } from './NavAuthActions';
import MobileNavChildren from './MobileNavChildren';

const SUBMENU_EASE = [0.22, 1, 0.36, 1] as const;

/** Drawer is always on a dark scrim; use real white rather than .text-white (--text-inverse is black in default theme). */
const MANROPE = '"Manrope", sans-serif' as const;
/** Homepage hero gold (SimpleNonprofitLanding headline accent). */
const HERO_GOLD = '#EBC969' as const;
/** Primary drawer links mirror the hero headline type: light weight, tight tracking. */
const mobilePrimaryLinkStyle = {
  fontFamily: MANROPE,
  color: '#ffffff',
  fontWeight: 300,
  letterSpacing: '-0.015em',
  lineHeight: 1.2,
} as const;
// Animates to the content's own height: the Product submenu carries a
// description per item and outgrew the fixed max-height the drawer used to cap
// every submenu at, which clipped its last entries.
const resourcesSubmenuVariants = {
  collapsed: {
    height: 0,
    opacity: 0,
    transition: {
      height: { duration: 0.42, ease: SUBMENU_EASE },
      opacity: { duration: 0.22 },
    },
  },
  expanded: {
    height: 'auto',
    opacity: 1,
    transition: {
      height: { duration: 0.52, ease: SUBMENU_EASE },
      opacity: { duration: 0.38, delay: 0.06 },
    },
  },
};

type MobileNavMenuProps = {
  isOpen: boolean;
  onClose: () => void;
  user: { email?: string | null } | null;
  personaCta: PersonaCta | null;
};

/**
 * Full-screen marketing mobile menu matching desktop NAV_TOP_LINKS + Resources + auth (NavContent).
 * Uses full-bleed panel (no `right-12` strip) so the navbar hamburger is not left visible beside the drawer.
 * Signed-in footer renders Open dashboard, My billing, and Log out so mobile matches desktop account actions.
 */
// dialog-contract: exempt -- 2026-09-02 D1.1a: marketing site navigation drawer, not a workspace dialog; it never stacks with a Modal and keeps its own scrim and Escape
const MobileNavMenu = ({ isOpen, onClose, user, personaCta }: MobileNavMenuProps) => {
  const navigate = useNavigate();
  // Tracks which NAV_TOP_LINKS dropdown is currently expanded in the mobile
  // drawer. Mobile can only show one expanded section at a time.
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) setOpenDropdownId(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const go = (to: string) => {
    navigate(to);
    onClose();
  };

  // Persona-resolved entry (nonprofit dashboard, funder desk), falling back to /dashboard.
  const personaPill = resolvePersonaPillTarget(personaCta);
  const dashboardHref = personaPill?.href ?? '/dashboard';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            role="presentation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{ zIndex: 199500 }}
            className="fixed inset-0 bg-black/55"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed inset-0 z-extreme flex flex-col bg-black-overlay p-8 pt-16"
          >
            <div className="mb-10 flex items-center justify-between gap-4">
              <span
                className="text-2xl"
                style={{
                  fontFamily: MANROPE,
                  fontWeight: 300,
                  color: HERO_GOLD,
                  letterSpacing: '-0.015em',
                  lineHeight: 1.2,
                }}
              >
                Mindlight
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={onClose}
                className="btn-reset flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-white/15 transition-base hover:bg-white/10"
                style={{ color: '#ffffff' }}
              >
                <X size={22} strokeWidth={2.25} />
              </button>
            </div>

            <nav
              className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-y-4 overflow-y-auto overflow-x-hidden pr-2"
              style={{ fontFamily: MANROPE }}
            >
              {NAV_TOP_LINKS.map((item) => {
                if (item.type === 'link') {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => go(item.to)}
                      style={mobilePrimaryLinkStyle}
                      className="btn-reset w-full py-6 text-left text-3xl font-light"
                    >
                      {item.label}
                    </button>
                  );
                }

                const children = NAV_TOP_DROPDOWN_CHILDREN[item.id] || [];
                const isExpanded = openDropdownId === item.id;
                return (
                  <div key={item.id} className="flex-shrink-0">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={`mobile-nav-${item.id}-sub`}
                      id={`mobile-nav-${item.id}-trigger`}
                      onClick={() => setOpenDropdownId((cur) => (cur === item.id ? null : item.id))}
                      className="btn-reset flex w-full items-center justify-between py-6 text-3xl font-light"
                      style={mobilePrimaryLinkStyle}
                    >
                      <span>{item.label}</span>
                      <ChevronRight
                        size={22}
                        aria-hidden
                        strokeWidth={2}
                        className={`shrink-0 transition-transform duration-300 ease-out ${
                          isExpanded ? 'rotate-90' : ''
                        }`}
                        style={{ color: 'rgba(255, 255, 255, 0.72)' }}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isExpanded ? (
                        <motion.div
                          key={`${item.id}-submenu`}
                          id={`mobile-nav-${item.id}-sub`}
                          role="region"
                          aria-labelledby={`mobile-nav-${item.id}-trigger`}
                          initial="collapsed"
                          animate="expanded"
                          exit="collapsed"
                          variants={resourcesSubmenuVariants}
                          className="overflow-hidden pl-2"
                        >
                          <MobileNavChildren items={children} onGo={go} onClose={onClose} />
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                );
              })}
            </nav>

            <div className="mt-auto border-t border-white/10 pt-8">
              {user ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3 pb-1">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/15">
                      <User size={18} style={{ color: 'rgba(255, 255, 255, 0.7)' }} />
                    </div>
                    <span
                      className="truncate text-sm font-semibold"
                      style={{
                        fontFamily: MANROPE,
                        color: '#ffffff',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {user.email}
                    </span>
                  </div>
                  <Link
                    to={dashboardHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="btn-reset flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 py-3 text-center text-xs font-extrabold uppercase tracking-widest no-underline"
                    style={{
                      minHeight: 44,
                      fontFamily: MANROPE,
                      color: '#ffffff',
                      letterSpacing: '0.16em',
                    }}
                  >
                    <span>Open dashboard</span>
                  </Link>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => go('/billing')}
                      className="btn-reset flex items-center justify-center gap-2 rounded-xl border border-white/15 py-3 text-center text-xs font-bold uppercase tracking-widest"
                      style={{
                        minHeight: 44,
                        fontFamily: MANROPE,
                        color: '#ffffff',
                        letterSpacing: '0.12em',
                      }}
                    >
                      <span>My billing</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        void escapeSignOut();
                      }}
                      className="btn-reset flex items-center justify-center gap-2 rounded-xl border border-white/15 py-3 text-center text-xs font-bold uppercase tracking-widest"
                      style={{
                        minHeight: 44,
                        fontFamily: MANROPE,
                        color: '#ffffff',
                        letterSpacing: '0.12em',
                      }}
                    >
                      <span>Log out</span>
                    </button>
                  </div>
                </div>
              ) : (
                <Link
                  to="/login"
                  onClick={onClose}
                  className="no-underline"
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '0.875rem 1rem',
                    borderRadius: '12px',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                    background: 'transparent',
                    textAlign: 'center',
                    fontFamily: MANROPE,
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    letterSpacing: '0.18em',
                    textTransform: 'uppercase',
                  }}
                >
                  Try it
                </Link>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default MobileNavMenu;
