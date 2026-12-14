import VolunteeringTab from '../components/VolunteeringTab';
import type { DonorRsvpRow, DonorVolunteerLog } from '../types';

/** Volunteering page: header plus the existing volunteering content. */
export interface GivingVolunteeringPageProps {
  upcomingEvents: DonorRsvpRow[];
  volunteerLogs: DonorVolunteerLog[];
  totalHours: number;
}

const GivingVolunteeringPage = ({
  upcomingEvents,
  volunteerLogs,
  totalHours,
}: GivingVolunteeringPageProps) => (
  <div>
    <h1 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 1.2rem' }}>Volunteering</h1>
    <VolunteeringTab
      upcomingEvents={upcomingEvents}
      volunteerLogs={volunteerLogs}
      totalHours={totalHours}
    />
  </div>
);

export default GivingVolunteeringPage;
