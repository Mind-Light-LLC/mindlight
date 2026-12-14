import { Calendar, Clock, Gavel, LayoutGrid, Printer, Ticket, Users } from 'lucide-react';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import {
  EVENT_WORKSPACE_TOKENS as T,
  EVENTS_ACCENT as EVENTS_ACCENT_FALLBACK,
} from './theme/workspaceTokens';
/**
 * Events workspace accent (vermilion #F4703A). The literal itself lives in
 * `@styles/eventWorkspaceTokens`, which is the one place it is defined; the
 * dashboard's own accent map still wins when it carries a value.
 */
export const EVENTS_ACCENT = DASHBOARD_TAB_ACCENTS?.events ?? EVENTS_ACCENT_FALLBACK;

/** Grouped sub-nav for Events, mirrors Financial Management / Programs chrome. */
export const EVENT_TAB_GROUPS = [
  {
    id: 'plan',
    label: 'Plan',
    icon: LayoutGrid,
    color: T.ink,
    children: [
      { id: 'overview', label: 'Overview', icon: Clock },
      { id: 'calendar', label: 'Calendar', icon: Calendar },
      { id: 'collateral', label: 'Print and Collateral', icon: Printer },
    ],
  },
  {
    id: 'revenue',
    label: 'Revenue',
    icon: Ticket,
    color: T.ink,
    children: [
      { id: 'ticketing', label: 'Ticketing', icon: Ticket },
      { id: 'auction', label: 'Auction Items', icon: Gavel },
    ],
  },
  {
    id: 'attendees',
    label: 'Attendees',
    icon: Users,
    color: T.ink,
    children: [{ id: 'attendance', label: 'Attendance', icon: Users }],
  },
];
