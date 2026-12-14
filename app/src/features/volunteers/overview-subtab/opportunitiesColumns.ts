import type { DataListColumn } from '@components/ui/dataList';

/** One row of the Upcoming Serving Dates list, as the overview subtab reads it. */
export interface OpportunityRow {
  id: string;
  title?: string | null;
  category?: string | null;
  location?: string | null;
  city?: string | null;
  state?: string | null;
  is_virtual?: boolean | null;
  start_date?: string | null;
  volunteers_filled?: number | null;
  volunteers_needed?: number | null;
}

export type OpportunitySortKey = 'title' | 'date' | 'filled';

/**
 * The overview query caps the list at ten upcoming dates, so this matches it:
 * one page today, and a pager the moment the cap lifts.
 */
export const OPPORTUNITY_PAGE_SIZE = 10;

/** Upcoming dates read soonest-first; fill reads fullest-first. */
export const OPPORTUNITY_COLUMNS: DataListColumn<OpportunityRow, OpportunitySortKey>[] = [
  { key: 'title', label: 'Opportunity Name', sortValue: (o) => o.title ?? null },
  {
    key: 'date',
    label: 'Next Date',
    sortValue: (o) => (o.start_date ? new Date(o.start_date) : null),
  },
  {
    key: 'filled',
    label: 'Filled Needs',
    sortValue: (o) =>
      o.volunteers_needed ? (o.volunteers_filled || 0) / o.volunteers_needed : null,
    defaultDir: 'desc',
  },
];

/**
 * One width per column, shared by the header strip and the table's colgroup,
 * so a div header lines up over `<td>` cells under a fixed table layout.
 */
export const OPPORTUNITY_COLUMN_WIDTHS: Record<OpportunitySortKey, string> = {
  title: '50%',
  date: '25%',
  filled: '25%',
};

export const OPPORTUNITY_HEADER_WIDTHS = Object.fromEntries(
  Object.entries(OPPORTUNITY_COLUMN_WIDTHS).map(([key, width]) => [key, `0 0 ${width}`]),
) as Record<OpportunitySortKey, string>;
