import { Link } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { ACCOUNT_TYPE_DOORS, type AccountTypeDoor } from '@features/auth';

/**
 * Quiet three-door persona row for signed-out visitors.
 *
 * Labels come verbatim from the create-account door catalog
 * (`ACCOUNT_TYPE_DOORS`, via the @features/auth barrel). The donor and funder
 * doors route to the pre-launch waitlist (`/waitlist?persona=<door>`) to gauge
 * interest; the nonprofit door continues into the live create-account flow.
 * Signed-in users get the PR 177 persona CTA instead, so this renders null
 * when a user session exists.
 */

/** Door destination: funders/donors gauge interest, nonprofits onboard live. */
function doorHref(door: AccountTypeDoor): string {
  return door === 'nonprofit' ? `/create-account?type=${door}` : `/waitlist?persona=${door}`;
}
export interface PersonaDoorRowProps {
  /** Slimmer paddings for the Section 5 repeat. */
  compact?: boolean;
}

function PersonaDoorRow({ compact = false }: PersonaDoorRowProps) {
  const { user } = useAuth() as { user: { id?: string } | null };

  if (user) return null;

  return (
    <nav
      aria-label="Choose how you want to start"
      className="hp-persona-door-row"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.6rem',
        justifyContent: 'center',
        marginTop: compact ? '0.9rem' : '1.1rem',
      }}
    >
      {ACCOUNT_TYPE_DOORS.map((door) => (
        <Link
          key={door.door}
          to={doorHref(door.door)}
          className="ml-glass-cta ml-glass-cta--aurora-gold"
          style={{
            textDecoration: 'none',
            fontSize: compact ? '0.78rem' : '0.82rem',
            padding: compact ? '0.62rem 0.95rem' : '0.7rem 1.05rem',
            minHeight: '44px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <span>{door.title}</span>
          <span aria-hidden style={{ opacity: 0.65, fontSize: '0.72em' }}>
            &rsaquo;
          </span>
        </Link>
      ))}
      <style>
        {`
          @media (max-width: 767px) {
            .hp-persona-door-row {
              flex-direction: column;
              align-items: stretch;
            }
            .hp-persona-door-row a {
              justify-content: center;
            }
          }
        `}
      </style>
    </nav>
  );
}

export default PersonaDoorRow;
