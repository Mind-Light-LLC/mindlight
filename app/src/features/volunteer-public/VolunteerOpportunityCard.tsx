import { useState, type CSSProperties } from 'react';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import { VolunteerEnquiryForm } from './VolunteerEnquiryForm';
import type { PublicVolunteerOpportunity } from './volunteerPublicModel';

const FONT = "'Manrope', system-ui, sans-serif";

const card: CSSProperties = {
  background: '#fff',
  border: '1px solid rgba(0,0,0,0.08)',
  borderRadius: 16,
  padding: '1.5rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.9rem',
  fontFamily: FONT,
};

const metaRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.4rem',
  fontSize: '0.85rem',
  color: '#555',
};

export interface VolunteerOpportunityCardProps {
  opportunity: PublicVolunteerOpportunity & {
    contact_name?: string | null;
    contact_email?: string | null;
  };
  accent: string;
  onAccent: string;
  /** The organization the posting belongs to: the id the door needs, the name the visitor reads. */
  nonprofitId: string;
  orgName: string;
  /**
   * The published contact address, or null. Since the coordination loop the
   * proposal goes through the volunteer-enquiry door, not a mail draft; the
   * address is only offered when the door cannot be reached.
   */
  fallbackEmail: string | null;
  onEnquire: (opportunity: PublicVolunteerOpportunity) => void;
  onSubmitted?: (opportunity: PublicVolunteerOpportunity, enquiryId: string | null) => void;
}

export function VolunteerOpportunityCard({
  opportunity,
  accent,
  onAccent,
  nonprofitId,
  orgName,
  fallbackEmail,
  onEnquire,
  onSubmitted,
}: VolunteerOpportunityCardProps) {
  const { title, description, category, when, where, spotsRemaining, requirements, skills } =
    opportunity;
  const coordinatorName = opportunity.contactName ?? opportunity.contact_name ?? null;
  const coordinatorEmail = opportunity.contactEmail ?? opportunity.contact_email ?? null;
  const full = spotsRemaining === 0;
  const [open, setOpen] = useState(false);
  const freshness = [
    `Published by ${orgName}`,
    opportunity.postedAt ? `posted ${opportunity.postedAt}` : null,
    opportunity.updatedAt && opportunity.updatedAt !== opportunity.postedAt
      ? `updated ${opportunity.updatedAt}`
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  return (
    <article style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#141414' }}>
          {title}
        </h3>
        {category && (
          <span
            style={{
              alignSelf: 'flex-start',
              padding: '0.25rem 0.6rem',
              borderRadius: 999,
              background: `${accent}1a`,
              color: accent,
              fontSize: '0.7rem',
              fontWeight: 800,
              whiteSpace: 'nowrap',
            }}
          >
            {category}
          </span>
        )}
      </div>

      {description && (
        <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.6, color: '#3f3f3f' }}>
          {description}
        </p>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.1rem' }}>
        {when && (
          <span style={metaRow}>
            <CalendarDays size={15} aria-hidden /> {when}
          </span>
        )}
        {where && (
          <span style={metaRow}>
            <MapPin size={15} aria-hidden /> {where}
          </span>
        )}
        {spotsRemaining !== null && (
          <span style={metaRow}>
            <Users size={15} aria-hidden />{' '}
            {full ? 'All spots taken for now' : `${spotsRemaining} spots open`}
          </span>
        )}
      </div>

      {requirements && (
        <p style={{ margin: 0, fontSize: '0.82rem', color: '#666' }}>
          <strong style={{ color: '#444' }}>Good to know:</strong> {requirements}
        </p>
      )}

      {skills.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {skills.map((skill) => (
            <span
              key={skill}
              style={{
                padding: '0.2rem 0.55rem',
                borderRadius: 8,
                background: 'rgba(0,0,0,0.04)',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#555',
              }}
            >
              {skill}
            </span>
          ))}
        </div>
      )}

      <p style={{ margin: 0, fontSize: '0.76rem', color: '#7a7a7a' }}>{freshness}</p>

      {(coordinatorName || coordinatorEmail) && (
        <p
          style={{
            margin: 0,
            fontSize: '0.8rem',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          <strong style={{ color: 'var(--ml-color-text-primary)' }}>Coordinator:</strong>{' '}
          {coordinatorName && coordinatorEmail
            ? `${coordinatorName} (${coordinatorEmail})`
            : coordinatorName || coordinatorEmail}
        </p>
      )}

      {open ? (
        <VolunteerEnquiryForm
          nonprofitId={nonprofitId}
          opportunityId={opportunity.id}
          opportunityTitle={title}
          accent={accent}
          onAccent={onAccent}
          fallbackEmail={fallbackEmail}
          onSubmitted={(enquiryId) => onSubmitted?.(opportunity, enquiryId)}
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            onEnquire(opportunity);
          }}
          style={{
            alignSelf: 'flex-start',
            padding: '0.7rem 1.3rem',
            borderRadius: 10,
            border: 0,
            background: accent,
            color: onAccent,
            fontFamily: FONT,
            fontSize: '0.85rem',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {full ? 'Ask to be next in line' : 'Ask to help with this'}
        </button>
      )}
    </article>
  );
}

export default VolunteerOpportunityCard;
