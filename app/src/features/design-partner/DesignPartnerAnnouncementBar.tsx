/**
 * @module features/design-partner/DesignPartnerAnnouncementBar
 *
 * The gold announcement strip above the public nav on the homepage. Its whole
 * job is to get a visitor who did not come looking for it to click through to
 * `/design-partner`.
 *
 * Positioning: fixed at the very top, above the nav's z-index, because the nav
 * is itself fixed at `top: 0` and would otherwise cover a bar in normal flow.
 * The shell offsets the nav by `ANNOUNCEMENT_BAR_HEIGHT` while this is visible,
 * so the two stack instead of overlapping.
 *
 * Dismissal persists in localStorage. An announcement a visitor has already
 * declined should not keep taking space on every later visit.
 *
 * On the `overlay/no-raw-fixed-overlay` baseline entry: this is page chrome, not
 * an overlay. It never covers content (the shell offsets the nav so the two
 * stack), it takes no focus, and there is nothing to trap or to close on
 * Escape. Routing it through the `Modal` primitive would add a portal, a
 * backdrop and a focus trap to a static strip. That is the case the rule's own
 * "if this really is not an overlay" escape hatch describes, so it is recorded
 * in `scripts/eslint/overlay-baseline.json` as a single declaration.
 */
import { Link } from 'react-router';
import { GrainOverlay } from '@components/ui/grain';

/**
 * Height the shell reserves for this bar when it is visible. The nav offset
 * reads this same constant, so the two can never drift apart.
 */
export const ANNOUNCEMENT_BAR_HEIGHT = 38;

const GOLD = '#D4AF37';
const INK = '#0a0a0c';

export interface DesignPartnerAnnouncementBarProps {
  onDismiss: () => void;
}

function DesignPartnerAnnouncementBar({ onDismiss }: DesignPartnerAnnouncementBarProps) {
  return (
    <aside
      aria-label="Design partner program"
      style={{
        // Already the grain layer's containing block: the overlay is absolute
        // and this is fixed, so it fills the strip without further help.
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: `${ANNOUNCEMENT_BAR_HEIGHT}px`,
        // Above the nav (100000) so the nav's own layers cannot paint over it.
        zIndex: 100001,
        background: GOLD,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.7rem',
        padding: '0 2.25rem 0 0.9rem',
        boxSizing: 'border-box',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      {/*
        The same grain the record covers wear. A flat gold band reads as a
        system notice; the texture makes it part of the same surface language as
        the rest of the product. Inert and aria-hidden, so it changes nothing
        about the strip's content, its dismiss control, or its focus order.
      */}
      <GrainOverlay data-testid="announcement-grain" />
      <p
        style={{
          margin: 0,
          color: INK,
          fontSize: 'clamp(0.7rem, 1.35vw, 0.8rem)',
          fontWeight: 700,
          letterSpacing: '-0.01em',
          lineHeight: 1.2,
          textAlign: 'center',
          // One line on a laptop, ellipsis rather than reflow on a phone, so the
          // bar's height never changes and the nav offset stays correct.
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        Design partner program: shape what gets built, and keep founding pricing for good.
      </p>

      <Link
        to="/design-partner"
        style={{
          flexShrink: 0,
          display: 'inline-flex',
          alignItems: 'center',
          background: '#ffffff',
          color: INK,
          textDecoration: 'none',
          padding: '0.26rem 0.75rem',
          borderRadius: '999px',
          fontSize: '0.66rem',
          fontWeight: 800,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
        }}
      >
        Learn more
      </Link>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss announcement"
        style={{
          position: 'absolute',
          right: '0.45rem',
          top: '50%',
          transform: 'translateY(-50%)',
          background: 'transparent',
          border: 0,
          cursor: 'pointer',
          color: INK,
          opacity: 0.55,
          fontSize: '0.95rem',
          lineHeight: 1,
          padding: '0.3rem 0.4rem',
          borderRadius: '6px',
        }}
      >
        ×
      </button>
    </aside>
  );
}

export default DesignPartnerAnnouncementBar;
