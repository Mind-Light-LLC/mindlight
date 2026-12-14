import type { DataListColumn } from '@components/ui/dataList';

/** Same page as the Staff roster beside it, so the two rosters in one tab page alike. */
export const VOLUNTEER_PAGE_SIZE = 10;

/** What the directory hook hands this table: a team row or a backend volunteer shaped like one. */
export interface VolunteerRow {
  id: string;
  status: string;
  total_hours?: number | null;
  joined_at?: string | null;
  phone?: string | null;
  allowed_tabs?: string[] | null;
  profiles?: {
    full_name?: string | null;
    avatar_url?: string | null;
    email?: string | null;
  } | null;
}

export type VolunteerSortKey = 'name' | 'hours' | 'status' | 'tags' | 'joined';

/** Logistics tags are placeholders today, so that column only labels. */
export const VOLUNTEER_COLUMNS: DataListColumn<VolunteerRow, VolunteerSortKey>[] = [
  { key: 'name', label: 'Name & Contact', sortValue: (m) => m.profiles?.full_name ?? null },
  { key: 'hours', label: 'Hours', sortValue: (m) => m.total_hours ?? 0, defaultDir: 'desc' },
  { key: 'status', label: 'Status', sortValue: (m) => m.status },
  { key: 'tags', label: 'Logistics & Tags' },
  {
    key: 'joined',
    label: 'Joined',
    sortValue: (m) => (m.joined_at ? new Date(m.joined_at) : null),
    defaultDir: 'desc',
  },
];

/** Mirrors the row grid (2fr 1fr 1fr 2.5fr 1fr) so the header lines up over the cells. */
export const VOLUNTEER_COLUMN_WIDTHS: Record<VolunteerSortKey, string> = {
  name: '2 1 0%',
  hours: '1 1 0%',
  status: '1 1 0%',
  tags: '2.5 1 0%',
  joined: '1 1 0%',
};
