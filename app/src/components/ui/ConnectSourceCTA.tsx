import { Link2 } from 'lucide-react';
import { dispatchDashboardSettingsNavigation } from '@lib/dashboardNavigation';

/**
 * The one door to Settings > Integrations.
 *
 * Every "connect your books / a bank / a CRM" affordance in the workspace goes
 * through this component so there is a single destination to keep correct.
 * Before this existed there were fourteen of them: four routed correctly, one
 * routed to the finance tab (where the integrations surface has not lived since
 * 2026-08-12), one typed a sentence into Phil's message box, and seven were
 * prose with no door at all.
 *
 * Navigation is dispatched, not drilled. `dispatchDashboardSettingsNavigation`
 * fires the same `PHIL_UI_ACTION_EVENT` the dashboard already listens on in
 * DashboardFrame, so an empty state nested six components deep does not need a
 * `setDashboardTab` prop threaded down to it. Callers that already hold a
 * navigation callback can pass `onNavigate` instead.
 *
 * Density: `inline` is the default because most callers are one-line empty
 * states inside a card that is already sized. Reach for `solid` only when the
 * connect action is the primary thing on the surface.
 */

export type ConnectSourceVariant = 'inline' | 'solid';

export interface ConnectSourceCTAProps {
  /** Button text. Say what connecting gets them, not "Go to settings". */
  label?: string;
  /** Workspace accent. Defaults to inheriting the surrounding text color. */
  accent?: string;
  variant?: ConnectSourceVariant;
  /** Overrides the dispatch. For callers that already hold a nav callback. */
  onNavigate?: () => void;
  /** Rendered before the control, for empty states that need a reason line. */
  reason?: string;
}

export default function ConnectSourceCTA({
  label = 'Connect books or bank',
  accent,
  variant = 'inline',
  onNavigate,
  reason,
}: ConnectSourceCTAProps) {
  const go = () => {
    if (onNavigate) {
      onNavigate();
      return;
    }
    dispatchDashboardSettingsNavigation('integrations', label);
  };

  const control =
    variant === 'solid' ? (
      <button
        type="button"
        onClick={go}
        style={{
          border: 'none',
          borderRadius: '999px',
          padding: '0.45rem 1rem',
          fontSize: '0.78rem',
          fontWeight: 700,
          color: '#fff',
          background: accent ?? 'var(--ml-color-text)',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
        }}
      >
        <Link2 size={13} aria-hidden />
        {label}
      </button>
    ) : (
      <button
        type="button"
        onClick={go}
        style={{
          border: 'none',
          background: 'none',
          padding: 0,
          font: 'inherit',
          fontWeight: 700,
          color: accent ?? 'inherit',
          textDecoration: 'underline',
          textUnderlineOffset: '0.2em',
          cursor: 'pointer',
        }}
      >
        {label}
      </button>
    );

  if (!reason) return control;

  return (
    <span style={{ display: 'inline' }}>
      {reason} {control}
    </span>
  );
}
