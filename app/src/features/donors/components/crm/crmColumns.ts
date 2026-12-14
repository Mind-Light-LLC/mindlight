import type { DataListColumn } from '@components/ui/dataList';
import type { DonationCreditReason, DonationCreditType } from '@api';

/** The Directory pages at 25 in both modes, flat and grouped by household. */
export const DONOR_PAGE_SIZE = 25;

export type DonorSortKey = 'name' | 'last' | 'total';

/** What the directory reads off a donor aggregate to draw and order a row. */
export interface DirectoryDonorRow {
  id: string;
  crmContactId?: string;
  donationIds?: unknown[];
  name?: string | null;
  email?: string | null;
  totalGiven: number;
  giftCount?: number;
  lastGift?: string | null;
  orgName?: string | null;
  affinity?: { tierConfig?: { label?: string; color?: string; icon?: string } | null } | null;
  /** Optional universal CRM donation credit attribution for inline badge rendering. */
  creditType?: DonationCreditType | null;
  creditReason?: DonationCreditReason | null;
  matchParentDonationId?: string | null;
}

/**
 * The directory's columns. Sorting used to run inside `useDonorList` with its
 * own comparator and a "desc on every fresh column" rule; the model owns it now,
 * so a name sorts A to Z first and money and dates open newest and largest.
 */
export const DONOR_COLUMNS: DataListColumn<DirectoryDonorRow, DonorSortKey>[] = [
  { key: 'name', label: 'Donor', sortValue: (d) => d.name || null },
  {
    key: 'last',
    label: 'Last gift',
    sortValue: (d) => (d.lastGift ? new Date(d.lastGift) : null),
    defaultDir: 'desc',
  },
  {
    key: 'total',
    label: 'Total given',
    align: 'right',
    sortValue: (d) => d.totalGiven,
    defaultDir: 'desc',
  },
];
