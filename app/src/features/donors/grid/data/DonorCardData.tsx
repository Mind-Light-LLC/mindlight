/**
 * The one data source for the Donors card page (grid/README.md). It calls
 * `useDonorList` once, plus the outreach and pledge reads, and folds them as the
 * tab bodies do, so a card face and its pop-up never disagree. Cards only read it,
 * through `useDonorCardData`; a card that needs a new field adds it here in a cell
 * of its own instead of calling a donor hook, since every `useDonorList` call
 * pages through every CRM contact again.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { PledgeWithInstallments } from '@api';
import { usePledges } from '@hooks/usePledges';
import { computeOrgCadenceDays } from '@lib/algorithms/donorReadiness';
import type { AttentionDonorInput } from '@lib/donorAttentionSignals';
import { useDonorList } from '../../hooks/useDonorList';
import {
  computeAttention,
  computeRisingDonors,
  type AttentionDonor,
} from '../../donor-attention/attentionSignals';
import { openThankYous } from '../../donor-attention/openThankYous';
import { computeTodayRetention, type TodayRetention } from '../../tab-phil-read/todayRetention';
import { aggregateDonorGiving, type DonorGivingSet } from '../../donor-reports/reportsModel';
import {
  buildLapsed,
  buildRetention,
  type LapsedDonor,
  type RetentionReport,
} from '../../donor-reports/reportsSeries';
import {
  commitmentTotals,
  nextDueInstallment,
  pledgeHealth,
  todayIso,
  type CommitmentTotals,
} from '../../donor-pledges/pledgeModel';
import type {
  OutreachActivityItem,
  OutreachApprovalItem,
} from '../../donor-outreach-log/outreachModel';
import { useOutreachApprovals } from '../../donor-outreach-log/useOutreachApprovals';
import { useOutreachActivity } from '../../donor-outreach-log/useOutreachActivity';

/** A read passed through as it stands: what it holds, whether it is loading, why it failed. */
export interface CardRead<T> {
  items: T[];
  loading: boolean;
  error: string | null;
}

/** Today's people, folded exactly as `AttentionView` and `DonorsTabPhilRead` fold them. */
export interface DonorPeople {
  /** Every donor `useDonorList` built: gift rows merged with CRM contacts. */
  donors: AttentionDonorInput[];
  loading: boolean;
  /** The contacts read failed. A face shows a failed read, never "no donors". */
  error: string | null;
  /** The contacts read hit its ceiling, so every list may be short. */
  contactsTruncated: boolean;
  /** Gifts on record across every donor. Zero means nobody can be judged yet. */
  giftsOnRecord: number;
  /** The usual gap between gifts, in days, that "Gone quiet" is judged against. */
  cadenceDays: number;
  /** Gave in the last 21 days. */
  thankYous: AttentionDonor[];
  /** Today's "Say thank you" list: `thankYous` with a gift not yet thanked in Mind Light. */
  thankYousOpen: AttentionDonor[];
  /** Today's "Gone quiet" list, and what they have given in all. */
  lapsing: AttentionDonor[];
  lapsingTotal: number;
  /** Today's "Quietly becoming major" list. */
  rising: AttentionDonor[];
  /** First gift in the last 45 days. */
  newDonors: AttentionDonor[];
  /** Gift rows received in the seven days before now, as Today's week strip counts. */
  week: { gifts: number; amount: number };
  /** The newest completed year's retention, as Today's strip shows it. */
  retention: TodayRetention;
}

/** One year's gifts: what the retention table does not already hold. */
export interface YearGifts {
  year: number;
  /** Every counted gift dated in the year, smallest first. */
  amounts: number[];
  /** Null when the year has no gifts, never a zero standing in for one. */
  average: number | null;
  median: number | null;
  /** Totals by month, January first, read off the date text. */
  months: number[];
}

/** The gift history, read as the Reports tab reads it. */
export interface CardGiving {
  /** The calendar year the Reports tab shows as "so far": January 1 through today. */
  year: number;
  /** Refunded and failed gifts are left out, and counted. */
  set: DonorGivingSet;
  /** Year over year, newest first. */
  retention: RetentionReport;
  thisYear: YearGifts;
  /** LYBUNT: gave last calendar year, not yet this one. The `lapsed` card's list. */
  lybunt: LapsedDonor[];
}

export interface CardOutreach {
  /** Comms drafts waiting on approval, from the 50 newest pending work items. */
  waiting: CardRead<OutreachApprovalItem>;
  /** Sent or approved sends in the last 50 activity rows: recent, not all time. */
  sent: CardRead<OutreachActivityItem>;
}

export interface CardPledges extends CardRead<PledgeWithInstallments> {
  /** Cancelled and written-off pledges are left out of all three. */
  totals: CommitmentTotals;
  overdue: number;
  dueSoon: number;
  /** The earliest unsettled installment on a pledge still open. */
  nextDue: { pledgeId: string; dueDate: string; amount: number; received: number } | null;
}

export interface DonorCardData {
  /** What the pop-ups hand to the tab bodies they reuse. */
  nonprofitId?: string;
  orgName?: string;
  donations: unknown[];
  /** When these figures were computed. */
  asOf: Date;
  people: DonorPeople;
  giving: CardGiving;
  outreach: CardOutreach;
  pledges: CardPledges;
}

/** What `useDonorList` answers with, as the people fold reads it. */
export type DonorRead = Pick<DonorPeople, 'donors' | 'loading' | 'error' | 'contactsTruncated'>;

interface GiftRow {
  amount?: unknown;
  received_date?: unknown;
  created_at?: unknown;
}

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;
const MONTH = /^\d{4}-(\d{2})/;

const asRow = (raw: unknown): GiftRow => (raw && typeof raw === 'object' ? (raw as GiftRow) : {});

/** `DonorsTabPhilRead`'s week count: rows dated in the seven days before `now`. */
function giftsThisWeek(donations: unknown[], now: Date): DonorPeople['week'] {
  let gifts = 0;
  let amount = 0;
  for (const row of donations.map(asRow)) {
    const when = row.received_date || row.created_at;
    const age = when ? now.getTime() - new Date(String(when)).getTime() : Number.NaN;
    if (age >= 0 && age <= MS_PER_WEEK) {
      gifts += 1;
      amount += Number(row.amount ?? 0) || 0;
    }
  }
  return { gifts, amount };
}

/**
 * Today's people from one donor list read. The narrow hook a borrowing page uses
 * (`donorPeople.tsx`) folds with this too, so Home's Today and the page's agree.
 */
export function foldPeople(read: DonorRead, donations: unknown[], now: Date): DonorPeople {
  const { donors } = read;
  const cadenceDays = computeOrgCadenceDays(donors);
  const { thankYous, lapsing, newDonors } = computeAttention(donors, cadenceDays, now);
  return {
    ...read,
    giftsOnRecord: donors.reduce((n, d) => n + Math.max(0, d.giftCount || 0), 0),
    cadenceDays,
    thankYous,
    thankYousOpen: openThankYous(thankYous, donations),
    lapsing,
    lapsingTotal: lapsing.reduce((sum, d) => sum + (d.totalGiven || 0), 0),
    rising: computeRisingDonors(donors, cadenceDays, now),
    newDonors,
    week: giftsThisWeek(donations, now),
    retention: computeTodayRetention(donations, now.getFullYear()),
  };
}

/** ReportsView's private `summarizeYear`, restated: no gifts reads as absent, not zero. */
function yearGifts(set: DonorGivingSet, year: number): YearGifts {
  const amounts: number[] = [];
  const months = Array.from({ length: 12 }, () => 0);
  for (const gift of set.donors.flatMap((donor) => donor.gifts)) {
    if (gift.year !== year) continue;
    amounts.push(gift.amount);
    const month = Number(MONTH.exec(gift.date ?? '')?.[1]) - 1;
    if (month >= 0 && month < 12) months[month] += gift.amount;
  }
  amounts.sort((a, b) => a - b);
  const mid = Math.floor(amounts.length / 2);
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (amounts.length === 0) return { year, amounts, average: null, median: null, months };
  const median = amounts.length % 2 === 1 ? amounts[mid] : (amounts[mid - 1] + amounts[mid]) / 2;
  return { year, amounts, average: total / amounts.length, median, months };
}

function foldGiving(donations: unknown[], now: Date): CardGiving {
  const year = now.getFullYear();
  const set = aggregateDonorGiving(donations);
  return {
    year,
    set,
    retention: buildRetention(set.donors, year),
    thisYear: yearGifts(set, year),
    lybunt: buildLapsed(set.donors, year, 'lybunt'),
  };
}

function foldPledges(
  read: { pledges: PledgeWithInstallments[]; loading: boolean; error: string },
  now: Date,
): CardPledges {
  const today = todayIso(now);
  let overdue = 0;
  let dueSoon = 0;
  let nextDue: CardPledges['nextDue'] = null;
  for (const pledge of read.pledges) {
    const health = pledgeHealth(pledge, pledge.installments, today);
    if (health === 'overdue') overdue += 1;
    if (health === 'dueSoon') dueSoon += 1;
    if (health === 'closed' || health === 'complete') continue;
    const next = nextDueInstallment(pledge.installments);
    if (next?.due_date && (!nextDue || next.due_date < nextDue.dueDate)) {
      nextDue = {
        pledgeId: pledge.id,
        dueDate: next.due_date,
        amount: Number(next.amount) || 0,
        received: Number(next.received_amount) || 0,
      };
    }
  }
  return {
    items: read.pledges,
    loading: read.loading,
    error: read.error || null,
    totals: commitmentTotals(read.pledges),
    overdue,
    dueSoon,
    nextDue,
  };
}

/** The Sent count `OutreachLog` shows: sent or approved, nothing else. */
const isSent = (item: OutreachActivityItem): boolean =>
  item.status === 'sent' || item.status === 'approved';

const DonorCardDataContext = createContext<DonorCardData | null>(null);

interface DonorCardDataProviderProps {
  nonprofitId?: string;
  /** Printed on year-end statements by the Reports pop-up. */
  orgName?: string;
  /** The workspace gift rows the Donors tabs read. */
  donations: unknown[];
  /** Pins the clock in tests. Left out, figures are dated when their data changes. */
  now?: Date;
  children: ReactNode;
}

export function DonorCardDataProvider({
  nonprofitId,
  orgName,
  donations,
  now,
  children,
}: DonorCardDataProviderProps) {
  const { donors, loading, error, contactsTruncated } = useDonorList(nonprofitId, donations);
  // A read only: approving runs in the Outreach pop-up's own queue, which knows the user.
  const approvals = useOutreachApprovals(nonprofitId, null);
  const activity = useOutreachActivity(nonprofitId);
  const { pledges: pledgeRows, loading: pledgesLoading, error: pledgesError } =
    usePledges(nonprofitId);

  const people = useMemo(
    () => foldPeople({ donors, loading, error, contactsTruncated }, donations, now ?? new Date()),
    [donors, loading, error, contactsTruncated, donations, now],
  );
  const giving = useMemo(() => foldGiving(donations, now ?? new Date()), [donations, now]);
  const pledges = useMemo(
    () =>
      foldPledges(
        { pledges: pledgeRows, loading: pledgesLoading, error: pledgesError },
        now ?? new Date(),
      ),
    [pledgeRows, pledgesLoading, pledgesError, now],
  );
  const value = useMemo<DonorCardData>(
    () => ({
      nonprofitId,
      orgName,
      donations,
      asOf: now ?? new Date(),
      people,
      giving,
      pledges,
      outreach: {
        waiting: { items: approvals.items, loading: approvals.loading, error: approvals.error },
        sent: {
          items: activity.items.filter(isSent),
          loading: activity.loading,
          error: activity.error,
        },
      },
    }),
    [
      nonprofitId,
      orgName,
      donations,
      now,
      people,
      giving,
      pledges,
      approvals.items,
      approvals.loading,
      approvals.error,
      activity.items,
      activity.loading,
      activity.error,
    ],
  );
  return <DonorCardDataContext.Provider value={value}>{children}</DonorCardDataContext.Provider>;
}

/** Every Donors card's figures. Read only inside `DonorCardDataProvider`. */
export function useDonorCardData(): DonorCardData {
  const value = useContext(DonorCardDataContext);
  if (!value) throw new Error('useDonorCardData is read inside DonorCardDataProvider only.');
  return value;
}
