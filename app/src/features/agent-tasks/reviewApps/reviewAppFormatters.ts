/**
 * Pure field extraction and privacy-scrubbing helpers for domain review cards.
 */

export type Bag = Readonly<Record<string, unknown>>;

export const isBag = (v: unknown): v is Bag =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function str(bags: readonly Bag[], ...keys: string[]): string | null {
  for (const bag of bags) {
    for (const key of keys) {
      const val = bag[key];
      if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    }
  }
  return null;
}

export function bool(bags: readonly Bag[], ...keys: string[]): boolean | null {
  for (const bag of bags) {
    for (const key of keys) {
      const val = bag[key];
      if (typeof val === 'boolean') return val;
    }
  }
  return null;
}

export function num(bags: readonly Bag[], ...keys: string[]): number | null {
  for (const bag of bags) {
    for (const key of keys) {
      const val = bag[key];
      const parsed = typeof val === 'string' && val.trim() ? Number(val) : val;
      if (typeof parsed === 'number' && Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

export function collectBags(draftAction: unknown, approvalRoute?: unknown): Bag[] {
  if (!isBag(draftAction)) return isBag(approvalRoute) ? [approvalRoute] : [];
  const out: Bag[] = [];
  for (const nestedKey of ['review', 'metadata', 'payload', 'args', 'params']) {
    if (isBag(draftAction[nestedKey])) out.push(draftAction[nestedKey] as Bag);
  }
  if (isBag(draftAction.taskAction) && isBag(draftAction.taskAction.args)) {
    out.push(draftAction.taskAction.args as Bag);
  }
  out.push(draftAction);
  if (isBag(approvalRoute)) out.push(approvalRoute);
  return out;
}

/** Formats "Maria Gonzalez" -> "Maria G.", stripping digits so IDs/account numbers never leak. */
export function formatResidentInitials(bags: readonly Bag[]): string {
  const cleanWord = (raw: string) => raw.replace(/[^A-Za-z'-]/g, '').trim();
  const first = cleanWord(str(bags, 'firstName', 'first_name', 'givenName') ?? '');
  const lastInitRaw = cleanWord(
    str(bags, 'lastInitial', 'last_initial', 'lastName', 'last_name', 'familyName') ?? '',
  );
  if (first) {
    const initial = lastInitRaw ? `${lastInitRaw.charAt(0).toUpperCase()}.` : '';
    return initial ? `${first} ${initial}` : first;
  }
  const combined = str(
    bags,
    'residentLabel',
    'resident_label',
    'residentName',
    'resident_name',
    'applicantName',
    'applicant_name',
  );
  if (combined) {
    const parts = combined
      .split(/\s+/)
      .map(cleanWord)
      .filter((p) => p.length > 0);
    if (parts.length >= 2) {
      return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
    }
    if (parts.length === 1) return parts[0];
  }
  return 'Resident applicant';
}

/** Keeps income-band labels while scrubbing raw currency figures or long digit sequences. */
export function sanitizeIncomeBand(raw: string | null): string {
  if (!raw) return 'Pending band calculation';
  const scrubbed = raw
    .replace(/\$[\d,]+(?:\.\d{1,2})?/g, '')
    .replace(/\b\d{5,}\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return scrubbed || 'Verified income band';
}

export function formatShortDate(raw: string | null): string | null {
  if (!raw) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const date = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])))
    : new Date(raw);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 32);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatHashPrefix(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/^sha256:/i, '').trim();
  const match = /^[0-9a-fA-F]{6,64}/.exec(cleaned);
  return match ? match[0].slice(0, 10).toLowerCase() : null;
}

export function formatUsd(bags: readonly Bag[]): string {
  const cents = num(bags, 'amountCents', 'amount_cents');
  const dollars = cents !== null ? cents / 100 : num(bags, 'amount', 'amountUsd', 'amount_usd');
  if (dollars === null || dollars < 0) return 'Amount pending';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(dollars);
}

export function formatPredicate(bags: readonly Bag[]): string {
  const direct = str(bags, 'predicateSummary', 'predicate_summary', 'conditionSummary');
  if (direct) return direct;
  for (const bag of bags) {
    if (isBag(bag.predicate)) {
      const p = bag.predicate;
      const field = typeof p.field === 'string' ? p.field : null;
      const op =
        typeof p.op === 'string' ? p.op : typeof p.operator === 'string' ? p.operator : null;
      const value = p.value !== undefined && p.value !== null ? String(p.value) : null;
      if (field && op && value !== null) return `${field} ${op} ${value}`;
    }
  }
  return 'Standing trigger condition';
}

export function formatCoalesceWindow(bags: readonly Bag[]): string {
  const label = str(bags, 'coalesceWindow', 'coalesce_window', 'coalesceLabel');
  if (label) return label;
  const mins = num(bags, 'coalesceMinutes', 'coalesce_minutes', 'coalesceWindowMinutes');
  if (mins !== null) return mins <= 0 ? 'Immediate' : `${Math.round(mins)} min`;
  const secs = num(bags, 'coalesceSeconds', 'coalesce_seconds', 'coalesceWindowSeconds');
  if (secs !== null) {
    if (secs <= 0) return 'Immediate';
    return secs >= 60 ? `${Math.round(secs / 60)} min` : `${Math.round(secs)} sec`;
  }
  return '15 min';
}
