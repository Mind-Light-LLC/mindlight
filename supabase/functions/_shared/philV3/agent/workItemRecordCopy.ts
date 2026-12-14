/**
 * Human record line for a staged work item.
 *
 * Approval copy names the grant, donor, amount, or date a person can recognize.
 * Id-shaped keys and uuid values stay in the trace. They never become
 * `key=uuid` or "not specified by the staged action".
 */
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_KEY = /(^id$|Id$|_id$)/;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

type Slot = 'grant' | 'donor' | 'program' | 'vendor' | 'name' | 'amount' | 'date';

const SLOT_BY_KEY: ReadonlyArray<readonly [RegExp, Slot]> = [
  [/^(grant_name|opportunity_name|funder_name|funder|award_name)$/, 'grant'],
  [/^(donor_name|donor)$/, 'donor'],
  [/^program_name$/, 'program'],
  [/^(vendor_name|vendor|payee)$/, 'vendor'],
  [/^(name|title)$/, 'name'],
  [/^(amount|award_amount|gift_amount|total)$/, 'amount'],
  [/^(date|due_date|award_date|transaction_date|gift_date)$/, 'date'],
];

function normKey(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

function slotFor(key: string): Slot | null {
  if (ID_KEY.test(key)) return null;
  const norm = normKey(key);
  for (const [pattern, slot] of SLOT_BY_KEY) {
    if (pattern.test(norm)) return slot;
  }
  return null;
}

function formatUsd(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const [whole, frac] = rounded.toFixed(2).split('.');
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac === '00' ? `$${withCommas}` : `$${withCommas}.${frac}`;
}

function formatDay(iso: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return null;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

function humanText(slot: Slot, value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return slot === 'amount' ? formatUsd(value) : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || UUID_RE.test(trimmed) || trimmed.length > 120) return null;
  if (slot === 'date') return formatDay(trimmed);
  if (slot === 'amount') {
    const numeric = Number(trimmed.replace(/[$,\s]/g, ''));
    return Number.isFinite(numeric) ? formatUsd(numeric) : trimmed;
  }
  return trimmed;
}

function nounFromTarget(target: string): string {
  const lower = target.toLowerCase();
  if (lower.includes('grant') || lower.includes('award') || lower.includes('opportunit')) {
    return 'Grant';
  }
  if (lower.includes('donor') || lower.includes('gift') || lower.includes('donation')) {
    return 'Donor';
  }
  if (lower.includes('program')) return 'Program';
  if (lower.includes('expense') || lower.includes('vendor') || lower.includes('bill')) {
    return 'Expense';
  }
  return 'Record';
}

function collectSlots(action: TaskActionV1): Partial<Record<Slot, string>> {
  const slots: Partial<Record<Slot, string>> = {};
  const sources: Array<Record<string, unknown>> = [action.args, action.groundingRefs ?? {}];
  for (const source of sources) {
    for (const [key, value] of Object.entries(source)) {
      const slot = slotFor(key);
      if (!slot || slots[slot]) continue;
      const text = humanText(slot, value);
      if (text) slots[slot] = text;
    }
  }
  return slots;
}

/** One line a person can approve, or null when the action only carries ids. */
export function formatWorkItemRecordLine(action: TaskActionV1): string | null {
  const slots = collectSlots(action);
  const bits: string[] = [];
  if (slots.grant) bits.push(`Grant: ${slots.grant}`);
  else if (slots.program) bits.push(`Program: ${slots.program}`);
  else if (slots.name) bits.push(`${nounFromTarget(action.target)}: ${slots.name}`);
  if (slots.donor) bits.push(`Donor: ${slots.donor}`);
  if (slots.vendor && !slots.donor) bits.push(`Vendor: ${slots.vendor}`);
  if (slots.amount) bits.push(bits.length > 0 ? slots.amount : `Amount: ${slots.amount}`);
  if (slots.date) {
    bits.push(
      slots.grant || bits.some((bit) => bit.startsWith('Grant:'))
        ? `due ${slots.date}`
        : `Date: ${slots.date}`,
    );
  }
  return bits.length > 0 ? bits.join(', ') : null;
}
