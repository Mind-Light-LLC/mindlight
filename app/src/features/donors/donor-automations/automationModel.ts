/**
 * The pure half of donor automations: aggregate raw gift rows into donors, and
 * decide which donors a rule matches right now.
 *
 * NOTHING HERE PERFORMS AN ACTION. `matchRule` is a read. It returns the donors
 * a rule would act on and the reason each one surfaced; running the action is
 * automationActions.ts, and every one of those runs through
 * `assistantActions.execute`. Keeping the decision separate from the act is what
 * makes the decision testable without a database.
 *
 * ── IDEMPOTENCY, and how it actually works ──────────────────────────────────
 *
 * There is no scheduler. A rule is evaluated in the browser each time a human
 * opens Outreach > Automations, so the SAME donor would match on every visit
 * forever. The fix is a fired key: a string that identifies one donor plus the
 * one occurrence that triggered the rule. Once a key is recorded on the rule row
 * (`fired_keys`), that occurrence is done and never acts again.
 *
 * The discriminator is chosen per trigger so that a genuinely new occurrence
 * produces a genuinely new key:
 *
 *   first_gift        `<donor>::first_gift`
 *                     A donor has exactly one first gift, so the key is bare.
 *   gift_at_or_above  `<donor>::gift_at_or_above:<gift date>:<amount>`
 *                     A second large gift is a new date or a new amount, so it
 *                     is a new key and fires again. The same gift never does.
 *   gone_quiet        `<donor>::gone_quiet:<last gift date>`
 *                     Silence after the SAME last gift is one event however many
 *                     times it is observed. When a new gift arrives and the donor
 *                     later goes quiet again, the last-gift date has moved and
 *                     the rule fires once more.
 *   gift_anniversary  `<donor>::gift_anniversary:<calendar year>`
 *                     Once per year, which is what an anniversary is.
 *
 * The donor half of the key is the normalized email, or `name:<lowercased name>`
 * when there is no email. That is the same identity contract `useDonorList` uses,
 * so the same human does not split into two keys because of casing.
 *
 * A key list is bounded (see MAX_FIRED_KEYS in the API module), so a donor who
 * matched long enough ago can eventually match again. That is stated in the UI
 * rather than hidden here.
 */
import type { DonorAutomationRule, DonorAutomationTriggerKind } from '@api';
import { TRIGGER_CATALOG, readTriggerValue } from './automationCatalog';

// ─── DONOR AGGREGATION ─────────────────────────────────────────────────

export interface AutomationGift {
  amount: number;
  /** The date the gift was RECEIVED. `created_at` is the row insert time. */
  date: string | null;
}

export interface AutomationDonor {
  /** Stable identity key: normalized email, else `name:<lowercased name>`. */
  key: string;
  name: string;
  email: string;
  giftCount: number;
  firstGiftDate: string | null;
  lastGiftDate: string | null;
  lastGiftAmount: number;
  gifts: AutomationGift[];
}

/** One raw donation row, as loosely as the mixed-source table hands it over. */
interface RawDonationRow {
  amount?: number | string | null;
  received_date?: string | null;
  created_at?: string | null;
  donor_email?: string | null;
  donor_name?: string | null;
  [key: string]: unknown;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const normEmail = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase() : '');
const normName = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase() : '');

function giftDateOf(row: RawDonationRow): string | null {
  const value = row.received_date || row.created_at;
  return typeof value === 'string' && value ? value : null;
}

function toAmount(value: unknown): number {
  const parsed = typeof value === 'string' ? parseFloat(value) : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isBefore(a: string | null, b: string | null): boolean {
  if (!a) return false;
  if (!b) return true;
  return new Date(a).getTime() < new Date(b).getTime();
}

/**
 * Group raw gift rows into donors. Money and dates come from `donations` only,
 * never from `crm_contacts` rollups (which are empty on every live org).
 */
export function aggregateAutomationDonors(donations: readonly unknown[]): AutomationDonor[] {
  const map = new Map<string, AutomationDonor>();
  for (const raw of donations ?? []) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as RawDonationRow;
    const email = normEmail(row.donor_email);
    const displayName = typeof row.donor_name === 'string' ? row.donor_name : '';
    const nameKey = normName(displayName);
    const key = email || (nameKey ? `name:${nameKey}` : 'anonymous');
    const date = giftDateOf(row);
    const amount = toAmount(row.amount);

    let donor = map.get(key);
    if (!donor) {
      donor = {
        key,
        name: displayName,
        email: typeof row.donor_email === 'string' ? row.donor_email.trim() : '',
        giftCount: 0,
        firstGiftDate: date,
        lastGiftDate: date,
        lastGiftAmount: amount,
        gifts: [],
      };
      map.set(key, donor);
    }
    donor.giftCount += 1;
    donor.gifts.push({ amount, date });
    if (!donor.name && displayName) donor.name = displayName;
    if (isBefore(date, donor.firstGiftDate)) donor.firstGiftDate = date;
    if (date && isBefore(donor.lastGiftDate, date)) {
      donor.lastGiftDate = date;
      donor.lastGiftAmount = amount;
    }
  }
  return [...map.values()];
}

// ─── MATCHING ──────────────────────────────────────────────────────────

export interface AutomationMatch {
  donor: AutomationDonor;
  /** The idempotency key for this donor plus this occurrence. */
  firedKey: string;
  /** What actually matched, in plain words, for the row and the task body. */
  reason: string;
}

export interface MatchContext {
  now: Date;
  /** The org's own median gap between gifts, from computeOrgCadenceDays. */
  orgCadenceDays: number;
}

function daysBetween(from: string | null, now: Date): number | null {
  if (!from) return null;
  const time = new Date(from).getTime();
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((now.getTime() - time) / DAY_MS));
}

function money(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function shortDate(value: string | null): string {
  if (!value) return 'an unrecorded date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'an unrecorded date';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Whole days until the next anniversary of `from`; null when undated. */
function daysToAnniversary(from: string | null, now: Date): number | null {
  if (!from) return null;
  const start = new Date(from);
  if (Number.isNaN(start.getTime())) return null;
  const candidate = new Date(now.getFullYear(), start.getMonth(), start.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (candidate.getTime() < today.getTime()) candidate.setFullYear(now.getFullYear() + 1);
  return Math.round((candidate.getTime() - today.getTime()) / DAY_MS);
}

type Matcher = (donor: AutomationDonor, value: number, ctx: MatchContext) => AutomationMatch | null;

const MATCHERS: Record<DonorAutomationTriggerKind, Matcher> = {
  first_gift: (donor, withinDays, ctx) => {
    if (donor.giftCount !== 1) return null;
    const age = daysBetween(donor.firstGiftDate, ctx.now);
    if (age === null || age > withinDays) return null;
    return {
      donor,
      firedKey: `${donor.key}::first_gift`,
      reason: `First gift of ${money(donor.lastGiftAmount)} on ${shortDate(donor.firstGiftDate)}.`,
    };
  },

  gift_at_or_above: (donor, minAmount, ctx) => {
    // The most recent qualifying gift, so a rule created today does not walk a
    // decade of back catalog: the fired key pins it to that one gift.
    let best: AutomationGift | null = null;
    for (const gift of donor.gifts) {
      if (gift.amount < minAmount) continue;
      if (!best || isBefore(best.date, gift.date)) best = gift;
    }
    if (!best) return null;
    const age = daysBetween(best.date, ctx.now);
    if (age === null) return null;
    return {
      donor,
      firedKey: `${donor.key}::gift_at_or_above:${best.date ?? 'undated'}:${Math.round(best.amount)}`,
      reason: `Gave ${money(best.amount)} on ${shortDate(best.date)}, at or above ${money(minAmount)}.`,
    };
  },

  gone_quiet: (donor, cadenceMultiple, ctx) => {
    const quietDays = daysBetween(donor.lastGiftDate, ctx.now);
    if (quietDays === null) return null;
    const threshold = Math.round(ctx.orgCadenceDays * cadenceMultiple);
    if (quietDays <= threshold) return null;
    return {
      donor,
      firedKey: `${donor.key}::gone_quiet:${donor.lastGiftDate}`,
      reason: `No gift for ${quietDays} days. Your own usual gap between gifts is ${Math.round(ctx.orgCadenceDays)} days, so this is past ${threshold}.`,
    };
  },

  gift_anniversary: (donor, windowDays, ctx) => {
    const until = daysToAnniversary(donor.firstGiftDate, ctx.now);
    if (until === null || until > windowDays) return null;
    const years = ctx.now.getFullYear() - new Date(donor.firstGiftDate as string).getFullYear();
    if (years < 1) return null;
    return {
      donor,
      firedKey: `${donor.key}::gift_anniversary:${ctx.now.getFullYear()}`,
      reason:
        until === 0
          ? `Today is ${years} year${years === 1 ? '' : 's'} since their first gift on ${shortDate(donor.firstGiftDate)}.`
          : `In ${until} day${until === 1 ? '' : 's'} it is ${years} year${years === 1 ? '' : 's'} since their first gift on ${shortDate(donor.firstGiftDate)}.`,
    };
  },
};

/**
 * Every donor this rule matches right now, already-fired occurrences included.
 * Filtering by `fired_keys` is `newMatches` below; this one is the raw read, so
 * a caller can also answer "how many donors has this ever matched".
 */
export function matchRule(
  rule: Pick<DonorAutomationRule, 'trigger_kind' | 'trigger_config'>,
  donors: readonly AutomationDonor[],
  ctx: MatchContext,
): AutomationMatch[] {
  const definition = TRIGGER_CATALOG[rule.trigger_kind];
  const matcher = MATCHERS[rule.trigger_kind];
  if (!definition || !matcher) return [];
  const value = readTriggerValue(rule.trigger_config, definition.param);
  const matches: AutomationMatch[] = [];
  for (const donor of donors) {
    const match = matcher(donor, value, ctx);
    if (match) matches.push(match);
  }
  return matches;
}

/**
 * "Checked 4 minutes ago" / "Never checked". Deliberately says CHECKED, not ran
 * or fired: the timestamp records that a browser evaluated the rule, which is
 * true whether or not anything matched.
 */
export function describeLastChecked(lastEvaluatedAt: string | null, now: Date): string {
  if (!lastEvaluatedAt) return 'Never checked';
  const time = new Date(lastEvaluatedAt).getTime();
  if (Number.isNaN(time)) return 'Never checked';
  const minutes = Math.max(0, Math.floor((now.getTime() - time) / 60000));
  if (minutes < 1) return 'Checked just now';
  if (minutes < 60) return `Checked ${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Checked ${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Checked ${days} day${days === 1 ? '' : 's'} ago`;
  return `Checked ${shortDate(lastEvaluatedAt)}`;
}

/** The matches this rule has not already acted on. */
export function newMatches(
  rule: Pick<DonorAutomationRule, 'trigger_kind' | 'trigger_config' | 'fired_keys'>,
  donors: readonly AutomationDonor[],
  ctx: MatchContext,
): AutomationMatch[] {
  const seen = new Set(rule.fired_keys ?? []);
  return matchRule(rule, donors, ctx).filter((m) => !seen.has(m.firedKey));
}
