/**
 * MobileNavChildren: the expanded list under one dropdown in the mobile
 * drawer. Mirrors the desktop popover: same children, same group captions,
 * and the description as a compact second line under the label.
 *
 * Extracted from MobileNavMenu so the drawer stays within its line budget.
 */
import { motion } from 'framer-motion';
import { Link } from 'react-router';
import type { NavDropdownChild } from '@/config/navigation';
import { groupNavChildren } from './groupNavChildren';

const MANROPE = '"Manrope", sans-serif' as const;
/** Homepage hero gold, the same accent the drawer's wordmark uses. */
const FEATURED_GOLD = '#EBC969';
const SUBMENU_EASE = [0.22, 1, 0.36, 1] as const;

const linkStyle = {
  fontFamily: MANROPE,
  color: '#ffffff',
  letterSpacing: '0.1em',
  lineHeight: 1.65,
  fontSize: '1.125rem',
  fontWeight: 500,
} as const;

const descriptionStyle = {
  display: 'block',
  marginTop: 2,
  fontFamily: MANROPE,
  color: 'rgba(255, 255, 255, 0.62)',
  letterSpacing: '0.01em',
  lineHeight: 1.45,
  fontSize: '0.875rem',
  fontWeight: 400,
} as const;

const captionStyle = {
  fontFamily: MANROPE,
  color: 'rgba(255, 255, 255, 0.5)',
  fontSize: '0.7rem',
  fontWeight: 700,
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
} as const;

const itemVariants = {
  collapsed: { opacity: 0, x: -18 },
  expanded: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: {
      opacity: { duration: 0.42, ease: SUBMENU_EASE, delay: 0.1 + i * 0.07 },
      x: { duration: 0.48, ease: SUBMENU_EASE, delay: 0.08 + i * 0.07 },
    },
  }),
};

const ChildBody = ({ child }: { child: NavDropdownChild }) => (
  <>
    <span
      style={
        child.featured
          ? { display: 'block', color: FEATURED_GOLD, fontSize: '1.3rem' }
          : { display: 'block' }
      }
    >
      {child.label}
    </span>
    {child.description ? <span style={descriptionStyle}>{child.description}</span> : null}
  </>
);

interface MobileNavChildrenProps {
  items: NavDropdownChild[];
  /** Navigate in place and close the drawer. */
  onGo: (to: string) => void;
  onClose: () => void;
}

const MobileNavChildren = ({ items, onGo, onClose }: MobileNavChildrenProps) => {
  return (
    <div className="flex flex-col gap-4 pb-5 pt-2">
      {groupNavChildren(items).map((section, s) => (
        <div
          key={section.group ?? `ungrouped-${s}`}
          role={section.group ? 'group' : undefined}
          aria-label={section.group}
          className="flex flex-col gap-4"
        >
          {section.group ? (
            <div className="px-4 pt-1" style={captionStyle}>
              {section.group}
            </div>
          ) : null}
          {section.items.map((child) => {
            // Stagger by position in the whole list, so a second section
            // continues the cascade instead of restarting it.
            const i = items.indexOf(child);
            return (
              <motion.div
                key={child.id}
                custom={i}
                initial="collapsed"
                animate="expanded"
                exit="collapsed"
                variants={itemVariants}
              >
                {child.newTab ? (
                  // Opens a tab instead of navigating, so this one is a real
                  // anchor rather than an onGo button. The drawer still
                  // closes: the current tab stays on this page, and leaving it
                  // open would hide what the visitor came back to.
                  <Link
                    to={child.to}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${child.label} (opens in a new tab)`}
                    data-testid={`mobile-nav-child-${child.id}`}
                    onClick={onClose}
                    style={{ ...linkStyle, display: 'block' }}
                    className={`btn-reset w-full rounded-xl px-4 ${child.description ? 'py-3' : 'py-4'} text-left no-underline transition-colors duration-200 hover-bg-white-op-4`}
                  >
                    <ChildBody child={child} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => onGo(child.to)}
                    style={linkStyle}
                    data-testid={`mobile-nav-child-${child.id}`}
                    className={`btn-reset w-full rounded-xl px-4 ${child.description ? 'py-3' : 'py-4'} text-left transition-colors duration-200 hover-bg-white-op-4`}
                  >
                    <ChildBody child={child} />
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

export default MobileNavChildren;
