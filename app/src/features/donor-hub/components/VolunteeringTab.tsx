import { CalendarClock } from 'lucide-react';
import { EmptyState } from '@components/ui/glass';
import type { DonorRsvpRow, DonorVolunteerLog } from '../types';

export interface VolunteeringTabProps {
  upcomingEvents: DonorRsvpRow[];
  volunteerLogs: DonorVolunteerLog[];
  totalHours: number;
}

const sectionLabelStyle: React.CSSProperties = {
  fontSize: '0.62rem',
  color: '#D4AF37',
  fontFamily: 'Manrope, sans-serif',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
};

/** Volunteering: upcoming RSVPs and logged hours with plain labels. */
const VolunteeringTab = ({ upcomingEvents, volunteerLogs, totalHours }: VolunteeringTabProps) => {
  if (upcomingEvents.length === 0 && volunteerLogs.length === 0) {
    return (
      <EmptyState
        icon={CalendarClock}
        size="sm"
        title="No volunteering yet"
        description="Events you RSVP to and hours you log appear here."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <div
          style={{
            flex: 1,
            padding: '0.8rem',
            background: 'rgba(212, 175, 55, 0.08)',
            borderRadius: '10px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#D4AF37' }}>{totalHours}</div>
          <div style={{ fontSize: '0.55rem', color: '#999' }}>Logged hours</div>
        </div>
        <div
          style={{
            flex: 1,
            padding: '0.8rem',
            background: 'rgba(255,255,255,0.04)',
            borderRadius: '10px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#F5EFE0' }}>
            {upcomingEvents.length}
          </div>
          <div style={{ fontSize: '0.55rem', color: '#999' }}>Upcoming</div>
        </div>
      </div>

      {upcomingEvents.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={sectionLabelStyle}>Upcoming events</div>
          {upcomingEvents.map((rsvp) =>
            rsvp.nonprofit_events ? (
              <div
                key={rsvp.nonprofit_events.id}
                style={{
                  padding: '0.9rem',
                  background: 'rgba(212, 175, 55, 0.05)',
                  borderRadius: '12px',
                  border: '1px solid rgba(212, 175, 55, 0.2)',
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                  {rsvp.nonprofit_events.title}
                </div>
                <div style={{ fontSize: '0.58rem', color: '#999', marginTop: '0.2rem' }}>
                  {new Date(rsvp.nonprofit_events.event_date).toLocaleDateString()}
                </div>
              </div>
            ) : null,
          )}
        </div>
      )}

      {volunteerLogs.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ ...sectionLabelStyle, color: '#999' }}>Logged hours</div>
          {volunteerLogs.slice(0, 5).map((log) => (
            <div
              key={log.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                opacity: 0.75,
              }}
            >
              <div style={{ fontSize: '0.65rem' }}>{log.nonprofits?.name ?? 'Organization'}</div>
              <div style={{ fontSize: '0.65rem', fontWeight: 700 }}>
                {Number.isFinite(Number(log.hours)) ? Number(log.hours) : 0}h
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default VolunteeringTab;
