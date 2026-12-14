import type React from 'react';

export interface AttendeeRowProps {
  name: string;
  subtitle: React.ReactNode;
  subtitleColor?: string;
  avatar?: string | null;
  isCheckedIn: boolean;
  onCheckIn: () => void;
}

export interface ActionButtonProps {
  label: React.ReactNode;
  onClick: () => void;
  variant?: 'gold' | 'default';
  icon?: React.ReactNode;
}

export interface FundraiserProgressProps {
  grossSales: number;
  fundraiserGoal: number;
}

export interface RaffleItem {
  name: string;
  value: number | string;
}

export interface ActiveRafflesProps {
  raffleItems: RaffleItem[];
  drawRaffleWinner: (item: RaffleItem) => void;
}

export interface PublicEventLinkProps {
  selectedEventId: string;
}

export interface EventAssetsEvent {
  gallery_images?: string[] | null;
}

export interface EventAssetsProps {
  event?: EventAssetsEvent | null;
  selectedEventId: string;
  handleEventPhotoUpload: (file: File | undefined, selectedEventId: string) => void;
}

/** One `event_rsvps` row as the detail view reads it. */
export interface EventManagerRsvp {
  id: string;
  event_id: string;
  status: string;
  profiles?: { full_name?: string | null; avatar_url?: string | null } | null;
}

/** One `event_tickets` row as the detail view reads it. */
export interface EventManagerTicket {
  id: string;
  event_id: string;
  payment_status: string;
  check_in_status: string;
  total_charged: string | number;
  attendee_name?: string | null;
}

/** One `nonprofit_events` row as the detail view reads it. */
export interface EventManagerEvent extends EventAssetsEvent {
  id: string;
  title?: string | null;
  event_date?: string | null;
  location?: string | null;
  event_type?: string | null;
  event_metadata?: {
    features?: string[] | null;
    feature_data?: {
      fundraiser_goal?: string | number | null;
      raffle_items?: RaffleItem[] | null;
    } | null;
  } | null;
}

/**
 * The detail view's props. Data (`events`, `tickets`, `rsvps`) is forwarded
 * by `EventsView` from the workspace context; the rest is the shell bag
 * (`WorkspaceShellBag`, forwarded through the registry's `shellProps`).
 *
 * Until 2026-09-03 this list also carried `fetchRSVPs`, `fetchTickets` and
 * `isMobile`, none of which any parent supplied: the shell bag never had them
 * and EventsView had nothing to forward. A check-in updated the row and then
 * called `undefined`, so the write landed and the receipt never showed. The
 * refetch now comes from `useWorkspaceData().refresh`, which is where the rows
 * come from in the first place.
 */
export interface EventManagerProps {
  selectedEventId: string | null;
  setSelectedEventId: (id: string | null) => void;
  events: EventManagerEvent[];
  tickets: EventManagerTicket[];
  rsvps: EventManagerRsvp[];
  donations: Array<{ event_id?: string | null; amount?: number | null }>;
  handleEventPhotoUpload: EventAssetsProps['handleEventPhotoUpload'];
  navigate: (to: string) => void;
}
