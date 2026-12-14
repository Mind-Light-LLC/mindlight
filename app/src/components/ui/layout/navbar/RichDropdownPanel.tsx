/**
 * RichDropdownPanel: the body of a desktop nav popover whose children carry
 * descriptions (Product, Resources, Trust). Items render as label plus one
 * line, grouped under their `group` caption, with a wireframe preview on the
 * right that follows whichever item is hovered or keyboard-focused.
 *
 * NavDropdownPopover owns the glass chrome and the open/close state; this only
 * lays out the inside. The mobile drawer renders the same children through
 * MobileNavChild, so a new field on NavDropdownChild lands in both.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { NavDropdownChild } from '@/config/navigation';
import NavItemPreview from './NavItemPreview';
import { groupNavChildren } from './groupNavChildren';

const MANROPE = '"Manrope", sans-serif';
const GOLD = '#D4AF37';

interface RichDropdownPanelProps {
  items: NavDropdownChild[];
  isOpen: boolean;
  onChildClick: () => void;
}

const captionStyle = {
  padding: '0.35rem 0.75rem 0.25rem',
  color: 'rgba(255,255,255,0.5)',
  fontFamily: MANROPE,
  fontSize: '0.66rem',
  fontWeight: 700,
  letterSpacing: '0.16em',
  textTransform: 'uppercase',
} as const;

const RichChildLink = ({
  child,
  active,
  onActivate,
  onClick,
}: {
  child: NavDropdownChild;
  active: boolean;
  onActivate: () => void;
  onClick: () => void;
}) => (
  <Link
    to={child.to}
    // A Link with target set steps aside and lets the browser open the tab,
    // so cmd-click and middle-click keep working. noopener severs
    // window.opener on the new tab.
    target={child.newTab ? '_blank' : undefined}
    rel={child.newTab ? 'noopener noreferrer' : undefined}
    aria-label={child.newTab ? `${child.label} (opens in a new tab)` : undefined}
    data-testid={`nav-dropdown-child-${child.id}`}
    data-active={active ? 'true' : undefined}
    onClick={onClick}
    onMouseEnter={onActivate}
    onFocus={onActivate}
    data-featured={child.featured ? 'true' : undefined}
    style={{
      display: 'block',
      padding: child.featured ? '0.8rem 0.9rem' : '0.55rem 0.75rem',
      borderRadius: child.featured ? 10 : 8,
      textDecoration: 'none',
      // The featured lead tile keeps a gold hairline and a faint fill even at
      // rest, so it reads as the headline of the dropdown.
      border: child.featured ? '1px solid rgba(212, 175, 55, 0.35)' : '1px solid transparent',
      background: active
        ? 'rgba(212, 175, 55, 0.1)'
        : child.featured
          ? 'rgba(212, 175, 55, 0.05)'
          : 'transparent',
      transition: 'background 0.15s ease',
    }}
  >
    <span
      style={{
        display: 'block',
        color: active || child.featured ? GOLD : '#fff',
        fontFamily: MANROPE,
        fontSize: child.featured ? '1rem' : '0.85rem',
        fontWeight: 600,
        letterSpacing: '0.04em',
        transition: 'color 0.15s ease',
      }}
    >
      {child.label}
    </span>
    {child.description ? (
      <span
        style={{
          display: 'block',
          marginTop: 2,
          color: 'rgba(255,255,255,0.62)',
          fontFamily: MANROPE,
          fontSize: '0.75rem',
          fontWeight: 400,
          lineHeight: 1.45,
        }}
      >
        {child.description}
      </span>
    ) : null}
  </Link>
);

const RichDropdownPanel = ({ items, isOpen, onChildClick }: RichDropdownPanelProps) => {
  const firstId = items[0]?.id ?? '';
  const [activeId, setActiveId] = useState(firstId);

  // Each opening starts on the first item (the featured lead) rather than
  // wherever the last visit left off.
  useEffect(() => {
    if (!isOpen) setActiveId(firstId);
  }, [isOpen, firstId]);

  const activeIndex = Math.max(
    0,
    items.findIndex((c) => c.id === activeId),
  );
  const active = items[activeIndex];
  const sections = groupNavChildren(items);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 262px',
        gap: '0.6rem',
        padding: '0.6rem',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        {sections.map((section, i) => (
          <div
            key={section.group ?? `ungrouped-${i}`}
            role={section.group ? 'group' : undefined}
            aria-label={section.group}
            style={
              i > 0
                ? { borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '0.35rem' }
                : undefined
            }
          >
            {section.group ? <div style={captionStyle}>{section.group}</div> : null}
            {section.items.map((child) => (
              <RichChildLink
                key={child.id}
                child={child}
                active={child.id === active?.id}
                onActivate={() => setActiveId(child.id)}
                onClick={onChildClick}
              />
            ))}
          </div>
        ))}
      </div>
      {active ? (
        <NavItemPreview
          itemId={active.id}
          label={active.label}
          index={activeIndex}
          count={items.length}
        />
      ) : null}
    </div>
  );
};

export default RichDropdownPanel;
