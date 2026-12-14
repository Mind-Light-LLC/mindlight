import type { User } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';

type DonationRow = Database['public']['Tables']['donations']['Row'];
type NonprofitRow = Database['public']['Tables']['nonprofits']['Row'];
type SavedNonprofitRow = Database['public']['Tables']['saved_nonprofits']['Row'];
type VolunteerLogRow = Database['public']['Tables']['volunteer_logs']['Row'];
type EventRsvpRow = Database['public']['Tables']['event_rsvps']['Row'];
type NonprofitEventRow = Database['public']['Tables']['nonprofit_events']['Row'];

/** Donation row with the receipt-ready nonprofit join slice. */
export type DonorDonationRow = DonationRow & {
  nonprofits: Pick<NonprofitRow, 'name' | 'logo_url' | 'ein' | 'mailing_address'> | null;
};

/** saved_nonprofits row with the display join slice. */
export type SavedOrgRow = SavedNonprofitRow & {
  nonprofits: Pick<NonprofitRow, 'name' | 'logo_url'> | null;
};

export type DonorVolunteerLog = VolunteerLogRow & {
  nonprofits: Pick<NonprofitRow, 'name' | 'logo_url'> | null;
};

export type DonorRsvpRow = Pick<EventRsvpRow, 'event_id' | 'status'> & {
  nonprofit_events:
    | (Pick<NonprofitEventRow, 'id' | 'title' | 'event_date' | 'location'> & {
        nonprofits: Pick<NonprofitRow, 'name' | 'logo_url'> | null;
      })
    | null;
};

/** Contract returned by useDonorHubModel and consumed by the /giving pages. */
export interface DonorHubModel {
  user: User | null;
  donations: DonorDonationRow[];
  donationsLoading: boolean;
  /** Sum of amount where status === 'completed' only. */
  completedTotal: number;
  savedOrgs: SavedOrgRow[];
  savedLoading: boolean;
  volunteerLogs: DonorVolunteerLog[];
  upcomingEvents: DonorRsvpRow[];
  totalHours: number;
}
