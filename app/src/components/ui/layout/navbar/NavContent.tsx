/**
 * NavContent — the actual navbar bar (desktop/compact modes). Memoized for performance.
 * The right-side auth cluster (persona pill + MY ACCOUNT + Log In) lives in NavAuthActions.
 */
import { useState, useRef, useEffect, memo } from 'react';
import { Link } from 'react-router';
import { Menu } from 'lucide-react';
import { NAV_TOP_LINKS, NAV_TOP_DROPDOWN_CHILDREN } from '@/config/navigation';
import NavDropdownPopover from './NavDropdownPopover';
import NavAuthActions from './NavAuthActions';
import { useDropdownKeyboard } from './useDropdownKeyboard';
import type { NavContentProps } from './NavContent.types';

const NavContent = memo(
  ({
    color,
    logoPath,
    activeDropdown,
    onMouseEnter,
    onMouseLeave,
    user,
    isCompact,
    onMenuToggle,
    personaCta,
  }: NavContentProps) => {
    const [hoveredItem, setHoveredItem] = useState(null);
    // Tracks which NAV_TOP_LINKS dropdown is currently open (e.g. 'product',
    // 'resources', 'trust'). Only one can be open at a time on desktop.
    const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
    const dropdownRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const dropdownTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Use Cases dropdown is the keyboard-correct exemplar in v0.1.
    const useCasesKeyboard = useDropdownKeyboard({
      isOpen: openDropdownId === 'use-cases',
      setOpen: (open) => setOpenDropdownId(open ? 'use-cases' : null),
      containerRef: {
        get current() {
          return dropdownRefs.current['use-cases'];
        },
      },
    });

    // Close the open dropdown on outside click
    useEffect(() => {
      const handleClick = (e) => {
        if (openDropdownId) {
          const ref = dropdownRefs.current[openDropdownId];
          if (ref && !ref.contains(e.target)) {
            setOpenDropdownId(null);
          }
        }
      };
      document.addEventListener('mousedown', handleClick);
      return () => document.removeEventListener('mousedown', handleClick);
    }, [openDropdownId]);

    const navItemStyle = (id) => {
      const active = hoveredItem === id || activeDropdown === id;
      return {
        position: 'relative',
        color,
        textDecoration: 'none',
        fontSize: '0.875rem',
        fontFamily: '"Manrope", sans-serif',
        fontWeight: '600',
        display: 'flex',
        alignItems: 'center',
        cursor: 'pointer',
        // Gold rectangle on hover (replaces the old underline).
        background: active ? 'rgba(212, 175, 55, 0.12)' : 'transparent',
        border: `1px solid ${active ? 'rgba(212, 175, 55, 0.9)' : 'transparent'}`,
        borderRadius: '8px',
        padding: '0.4rem 0.75rem',
        transition: 'background 0.2s ease, border-color 0.2s ease',
      };
    };

    // Underline retired in favor of the gold hover rectangle above.
    const underlineStyle = (_id?: string) => ({ display: 'none' });

    // ── Compact mode: logo + hamburger ──
    if (isCompact) {
      return (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0 1.5rem',
            width: '100%',
            height: '100px',
            pointerEvents: 'auto',
          }}
        >
          <Link
            to="/"
            className="ml-nav-intro ml-nav-intro--logo"
            style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}
          >
            <img src={logoPath} alt="Mind Light" style={{ height: '60px', width: 'auto' }} />
          </Link>
          <button
            onClick={onMenuToggle}
            aria-label="Open menu"
            style={{
              background: 'none',
              border: 'none',
              color,
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Menu size={26} />
          </button>
        </div>
      );
    }

    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(200px, 1fr) auto minmax(200px, 1fr)',
          alignItems: 'center',
          padding: '0 4rem',
          width: '100%',
          height: '100px',
          pointerEvents: 'auto',
        }}
      >
        <Link
          to="/"
          className="ml-nav-intro ml-nav-intro--logo"
          style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}
        >
          <img src={logoPath} alt="Mind Light" style={{ height: '90px', width: 'auto' }} />
        </Link>

        {/* Center: Nav links */}
        <div
          style={{
            display: 'flex',
            gap: '0.75rem',
            alignItems: 'stretch',
          }}
        >
          {NAV_TOP_LINKS.map((item) => {
            if (item.type === 'dropdown') {
              const children = NAV_TOP_DROPDOWN_CHILDREN[item.id] || [];
              const isOpen = openDropdownId === item.id;
              const hasLocalPopover = children.length > 0;
              const isUseCases = item.id === 'use-cases';
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    dropdownRefs.current[item.id] = el;
                  }}
                  onMouseEnter={() => {
                    if (hasLocalPopover) {
                      if (dropdownTimeoutRef.current) clearTimeout(dropdownTimeoutRef.current);
                      setOpenDropdownId(item.id);
                    } else {
                      onMouseEnter(item.id);
                    }
                    setHoveredItem(item.id);
                  }}
                  onMouseLeave={() => {
                    if (hasLocalPopover) {
                      dropdownTimeoutRef.current = setTimeout(() => setOpenDropdownId(null), 250);
                    } else {
                      onMouseLeave();
                    }
                    setHoveredItem(null);
                  }}
                  style={{ display: 'flex', alignItems: 'center', position: 'relative' }}
                >
                  <button
                    style={navItemStyle(item.id) as React.CSSProperties}
                    aria-haspopup={isUseCases ? 'menu' : undefined}
                    aria-expanded={isUseCases ? isOpen : undefined}
                    onKeyDown={isUseCases ? useCasesKeyboard.onTriggerKeyDown : undefined}
                  >
                    {item.label}
                  </button>
                  <div style={underlineStyle(item.id) as React.CSSProperties} />

                  {hasLocalPopover && (
                    <NavDropdownPopover
                      itemId={item.id}
                      items={children}
                      isOpen={isOpen}
                      onChildClick={() => setOpenDropdownId(null)}
                      onChildKeyDown={isUseCases ? useCasesKeyboard.onChildKeyDown : undefined}
                    />
                  )}
                </div>
              );
            }

            return (
              <div
                key={item.id}
                style={{ display: 'flex', alignItems: 'center', position: 'relative' }}
              >
                <Link
                  to={item.to}
                  onMouseEnter={() => setHoveredItem(item.id)}
                  onMouseLeave={() => setHoveredItem(null)}
                  style={navItemStyle(item.id) as React.CSSProperties}
                >
                  {item.label}
                  <div style={underlineStyle(item.id) as React.CSSProperties} />
                </Link>
              </div>
            );
          })}
        </div>

        <NavAuthActions
          user={user}
          personaCta={personaCta ?? null}
          hoveredItem={hoveredItem}
          onHoverChange={setHoveredItem}
          color={color}
        />
      </div>
    );
  },
);
NavContent.displayName = 'NavContent';

export default NavContent;
