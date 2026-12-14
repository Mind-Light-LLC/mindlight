/**
 * Local popover for NAV_TOP_LINKS dropdown items in NavContent.
 *
 * Renders the dark glass dropdown with child links for Product, Use Cases,
 * Resources, and Trust. Use Cases is the keyboard-correct exemplar in v0.1:
 * it adds role="menu" / role="menuitem", tabIndex management, and arrow-key
 * handlers via the onChildKeyDown prop. The other dropdowns inherit only
 * the visual chrome.
 *
 * A dropdown whose children carry descriptions (Product, Resources, Trust)
 * renders the richer RichDropdownPanel inside the same chrome: label plus one
 * line, group captions, and a wireframe preview that follows hover and
 * keyboard focus.
 *
 * Extracted from NavContent.tsx to keep that file within its modularity
 * budget without changing behavior.
 */
import React from 'react';
import { Link } from 'react-router';
import type { NavDropdownChild } from '@/config/navigation';
import RichDropdownPanel from './RichDropdownPanel';

interface NavDropdownPopoverProps {
  /** Dropdown id (e.g. 'use-cases', 'product'). Drives keyboard-correct behavior on use-cases only. */
  itemId: string;
  /** Items to render as links. */
  items: NavDropdownChild[];
  /** True if the popover is currently open. */
  isOpen: boolean;
  /** Called when a child link is clicked. Used by the parent to close the popover. */
  onChildClick: () => void;
  /** Keyboard handler applied to child links when itemId === 'use-cases'. */
  onChildKeyDown?: (event: React.KeyboardEvent<HTMLAnchorElement>) => void;
}

const NavDropdownPopover: React.FC<NavDropdownPopoverProps> = ({
  itemId,
  items,
  isOpen,
  onChildClick,
  onChildKeyDown,
}) => {
  const isUseCases = itemId === 'use-cases';
  // A long plain dropdown (none today; Resources gained descriptions) lays out
  // as two columns of three so the bar stays compact.
  const rich = items.some((child) => Boolean(child.description));
  const twoColumn = !rich && items.length > 4;
  return (
    <div
      role={isUseCases ? 'menu' : undefined}
      style={{
        position: 'absolute',
        top: 'calc(100% + 15px)',
        left: '50%',
        transform: isOpen ? 'translateX(-50%) translateY(0)' : 'translateX(-50%) translateY(-10px)',
        minWidth: rich ? undefined : twoColumn ? '340px' : '200px',
        width: rich ? 'min(660px, calc(100vw - 2rem))' : undefined,
        background: 'rgba(10, 10, 10, 0.95)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderRadius: '12px',
        border: '1px solid rgba(255,255,255,0.1)',
        boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
        opacity: isOpen ? 1 : 0,
        pointerEvents: isOpen ? 'auto' : 'none',
        transition: 'opacity 0.2s ease, transform 0.2s ease',
        overflow: 'hidden',
        zIndex: 100001,
        ...(twoColumn
          ? {
              display: 'grid',
              gridAutoFlow: 'column',
              gridTemplateRows: 'repeat(3, auto)',
              gridTemplateColumns: 'repeat(2, minmax(150px, 1fr))',
              padding: '0.4rem',
              gap: 2,
            }
          : {}),
      }}
    >
      {rich ? (
        <RichDropdownPanel items={items} isOpen={isOpen} onChildClick={onChildClick} />
      ) : (
        items.map((child) => (
          <Link
            key={child.id}
            to={child.to}
            // A Link with target set steps aside and lets the browser open the
            // tab, so cmd-click and middle-click keep working and the label is
            // announced as leaving. noopener severs window.opener on the new tab.
            target={child.newTab ? '_blank' : undefined}
            rel={child.newTab ? 'noopener noreferrer' : undefined}
            aria-label={child.newTab ? `${child.label} (opens in a new tab)` : undefined}
            data-testid={`nav-dropdown-child-${child.id}`}
            onClick={onChildClick}
            role={isUseCases ? 'menuitem' : undefined}
            tabIndex={isUseCases ? (isOpen ? 0 : -1) : undefined}
            onKeyDown={isUseCases ? onChildKeyDown : undefined}
            style={{
              display: 'block',
              width: '100%',
              padding: twoColumn ? '0.6rem 0.85rem' : '0.85rem 1.2rem',
              color: '#fff',
              textDecoration: 'none',
              fontSize: '0.85rem',
              fontFamily: '"Manrope", sans-serif',
              fontWeight: '600',
              letterSpacing: '0.05em',
              cursor: 'pointer',
              borderRadius: 8,
              transition: 'background 0.15s ease, color 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(212, 175, 55, 0.1)';
              e.currentTarget.style.color = '#D4AF37';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = '#fff';
            }}
          >
            {child.label}
          </Link>
        ))
      )}
    </div>
  );
};

export default NavDropdownPopover;
