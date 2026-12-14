/**
 * Pure pledge logic for the Commitments surface. No React, no data access.
 *
 * Two jobs live here: generating an installment schedule from the four numbers
 * a user types, and deriving how a pledge is doing from its own rows. Nothing
 * derived here is ever stored. `pledges.status` carries only the four values
 * `pledges_status_check` permits (active / fulfilled / written_off / cancelled),
 * and the on-track / due-soon / overdue / complete reading below is a display
 * state computed from the schedule against today's date.
 */

import type { PledgeScheduleLine } from '@api';
import { orgLocalDate } from '@lib/orgLocalDate';

export type PledgeFrequency = 'monthly' | 'quarterly' | 'annually';

/** Months between installments, by frequency. */
export const FREQUENCY_MONTHS: Record<PledgeFrequency, number> = {
  monthly: 1,
  quarterly: 3,
  annually: 12,
};

export const FREQUENCY_LABELS: Record<PledgeFrequency, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annually: 'Annually',
};

/** An installment is "due soon" inside this many days. */
export const DUE_SOON_DAYS = 14;

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** The subset of a `pledge_installments` row this model reads. */
export interface InstallmentLike {
  id?: string;
  sequence_number?: number | null;
  due_date?: string | null;
  amount?: number | null;
  received_amount?: number | null;
  received_at?: string | null;
  status?: string | null;
}

/** The subset of a `pledges` row this model reads. */
export interface PledgeLike {
  total_amount?: number | null;
  received_amount?: number | null;
  status?: string | null;
}

export type PledgeHealth = 'complete' | 'closed' | 'overdue' | 'dueSoon' | 'onTrack';

export const HEALTH_LABELS: Record<PledgeHealth, string> = {
  complete: 'Complete',
  closed: 'Closed',
  overdue: 'Overdue',
  dueSoon: 'Due soon',
  onTrack: 'On track',
};

/** A pledge nobody is waiting on any more: cancelled, or written off. */
const CLOSED_STATUSES = new Set(['cancelled', 'written_off']);

export function isClosedPledge(pledge: PledgeLike): boolean {
  return CLOSED_STATUSES.has(pledge.status ?? '');
}

/** The status word for a row, said precisely rather than as a generic "Closed". */
export function pledgeHealthLabel(health: PledgeHealth, status?: string | null): string {
  if (health !== 'closed') return HEALTH_LABELS[health];
  return status === 'written_off' ? 'Written off' : 'Cancelled';
}

function toCents(amount: number | null | undefined): number {
  return Math.round((Number(amount) || 0) * 100);
}

/** Parse a YYYY-MM-DD date string into UTC parts. Null on anything else. */
function parseDay(iso: string | null | undefined): { y: number; m: number; d: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/** Today as YYYY-MM-DD in the org timezone, or the browser timezone when the org has none. */
export function todayIso(now: Date = new Date()): string {
  return orgLocalDate(now);
}

/**
 * Add whole months to a YYYY-MM-DD date, clamping to the end of the target
 * month. Jan 31 plus one month is Feb 28 (or 29), not Mar 3, because a pledge
 * paid on the 31st should not silently drift into the following month.
 */
export function addMonths(iso: string, months: number): string {
  const day = parseDay(iso);
  if (!day) return iso;
  const zeroBased = day.m - 1 + months;
  const year = day.y + Math.floor(zeroBased / 12);
  const month = ((zeroBased % 12) + 12) % 12;
  const lastOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const clamped = Math.min(day.d, lastOfMonth);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

/** Whole days from `iso` to `today`, positive when `iso` is in the future. */
export function daysUntil(
  iso: string | null | undefined,
  today: string = todayIso(),
): number | null {
  const target = parseDay(iso);
  const start = parseDay(today);
  if (!target || !start) return null;
  const a = Date.UTC(target.y, target.m - 1, target.d);
  const b = Date.UTC(start.y, start.m - 1, start.d);
  return Math.round((a - b) / MS_PER_DAY);
}

/**
 * Split a total into N dated installments.
 *
 * Split in cents so the lines always add back to the total exactly: any
 * remainder is spread one cent at a time across the earliest installments,
 * which keeps the last payment from being the odd one out.
 */
export function buildPledgeSchedule(params: {
  totalAmount: number;
  installmentCount: number;
  frequency: PledgeFrequency;
  startDate: string;
}): PledgeScheduleLine[] {
  const count = Math.floor(params.installmentCount);
  const total = toCents(params.totalAmount);
  if (!Number.isFinite(count) || count < 1 || total <= 0) return [];
  if (!parseDay(params.startDate)) return [];

  const step = FREQUENCY_MONTHS[params.frequency] ?? 1;
  const base = Math.floor(total / count);
  const remainder = total - base * count;

  return Array.from({ length: count }, (_, index) => ({
    sequenceNumber: index + 1,
    dueDate: addMonths(params.startDate, step * index),
    amount: (base + (index < remainder ? 1 : 0)) / 100,
  }));
}

/** An installment is settled once it is fully received or written off. */
export function isSettled(installment: InstallmentLike): boolean {
  if (installment.status === 'written_off') return true;
  return toCents(installment.received_amount) >= toCents(installment.amount);
}

/** Received something, but not the whole installment. */
export function isPartlyReceived(installment: InstallmentLike): boolean {
  const received = toCents(installment.received_amount);
  return received > 0 && received < toCents(installment.amount);
}

/** The earliest unsettled installment, or null when the schedule is done. */
export function nextDueInstallment(installments: InstallmentLike[]): InstallmentLike | null {
  const open = installments.filter((i) => !isSettled(i) && i.due_date);
  if (open.length === 0) return null;
  return open.reduce((earliest, candidate) =>
    (candidate.due_date ?? '') < (earliest.due_date ?? '') ? candidate : earliest,
  );
}

/**
 * How a pledge reads today. Complete when the money is all in or the schedule
 * has nothing left open; otherwise the next unsettled installment decides.
 *
 * A cancelled or written-off pledge reads `closed` before anything else is
 * considered. Nothing is owed on one, so calling it "Overdue" off a due date
 * that no longer means anything would be a status the data does not support.
 * Our own cancel path soft-deletes and the list filters those out, but a
 * connector import can carry either status with `deleted_at` null.
 */
export function pledgeHealth(
  pledge: PledgeLike,
  installments: InstallmentLike[],
  today: string = todayIso(),
): PledgeHealth {
  const total = toCents(pledge.total_amount);
  if (isClosedPledge(pledge)) return 'closed';
  if (pledge.status === 'fulfilled') return 'complete';
  if (total > 0 && toCents(pledge.received_amount) >= total) return 'complete';

  const next = nextDueInstallment(installments);
  if (!next) return 'complete';

  const days = daysUntil(next.due_date, today);
  if (days === null) return 'onTrack';
  if (days < 0) return 'overdue';
  if (days <= DUE_SOON_DAYS) return 'dueSoon';
  return 'onTrack';
}

/** Fraction of the promise received, clamped to 0..1. Zero-total pledges read 0. */
export function pledgeProgress(pledge: PledgeLike): number {
  const total = toCents(pledge.total_amount);
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, toCents(pledge.received_amount) / total));
}

export interface CommitmentTotals {
  committed: number;
  received: number;
  outstanding: number;
}

/**
 * The three figures on the tab header. Outstanding never reads negative.
 *
 * Cancelled and written-off pledges are excluded from all three. They are still
 * listed, because the record stays visible, but counting them would report as
 * "outstanding" money the org has already decided it is not going to receive,
 * which is a figure the data does not support.
 */
export function commitmentTotals(pledges: PledgeLike[]): CommitmentTotals {
  const open = pledges.filter((p) => !isClosedPledge(p));
  const committed = open.reduce((sum, p) => sum + toCents(p.total_amount), 0);
  const received = open.reduce((sum, p) => sum + toCents(p.received_amount), 0);
  return {
    committed: committed / 100,
    received: received / 100,
    outstanding: Math.max(0, committed - received) / 100,
  };
}

/**
 * What the "total received" field on the payment form starts at.
 *
 * `recordPledgePayment` REPLACES `pledge_installments.received_amount`; it does
 * not add to it, so that a correction can never leave the parent pledge
 * drifting. The field must therefore mean the running total for the
 * installment, and it defaults to the whole scheduled amount because settling
 * it is the common case.
 *
 * It must NEVER default to the remaining balance. Prefilling the remainder on
 * a part-paid installment and writing that value back erases the earlier
 * payment: $40 recorded against a $100 line, then a prefilled $60 saved, leaves
 * $60 received instead of $100.
 */
export function totalReceivedDefault(installment: InstallmentLike): number {
  return Math.max(toCents(installment.amount), toCents(installment.received_amount)) / 100;
}

/** Whole-dollar money, matching the rest of the donors workspace. */
export function formatMoney(amount: number | null | undefined): string {
  return `$${Math.round(Number(amount) || 0).toLocaleString()}`;
}

/** A due date as "Mar 1, 2026". Returns an em-dash-free placeholder when unset. */
export function formatDay(iso: string | null | undefined): string {
  const day = parseDay(iso);
  if (!day) return 'No date';
  return new Date(Date.UTC(day.y, day.m - 1, day.d)).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
