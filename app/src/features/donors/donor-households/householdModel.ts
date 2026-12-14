/**
 * Household rollups: the pure derivation behind the Directory's grouping mode.
 *
 * WHY EVERY NUMBER HERE IS DERIVED FROM GIFTS. crm_contacts.total_given and
 * crm_contacts.last_gift_date are populated on ZERO of 4,214 prod rows, so a
 * household total read off a contact rollup would be a fabricated zero. Every
 * figure below comes from the donation rows the workspace already loaded.
 *
 * WHY A GIFT CANNOT BE COUNTED TWICE. Two things could double count a household:
 *   1. Two members whose aggregates share a donation id. Prevented by unioning
 *      member donation ids into a Set and summing each id exactly once, rather
 *      than adding up member totals.
 *   2. A soft credit naming a member for a gift the household already recorded
 *      (spouse A's gift soft credited to spouse B). Prevented by adding a credit
 *      only when its donation id is absent from the recorded set. Those skipped
 *      credits are counted in `alreadyCountedCreditCount` rather than dropped
 *      silently, so the UI can say the number was suppressed on purpose.
 *
 * WHAT A SOFT CREDIT IS. Attribution, never money. `recordedTotal` is the sum of
 * gifts actually recorded to members and NEVER includes soft credits.
 * `softCreditedTotal` is kept separate, and `attributedTotal` is the sum of the
 * two, offered only where the label says which one is being shown.
 *
 * ROLLUPS IGNORE THE DIRECTORY'S FILTERS ON PURPOSE. A household is rolled up
 * from its full membership, so searching or filtering the directory changes
 * which rows are visible but never changes a household's total. A number that
 * moved when you typed in a search box would not be a lifetime total.
 */

export type MemberRole = 'primary' | 'spouse' | 'member';

export const MEMBER_ROLES: readonly MemberRole[] = ['primary', 'spouse', 'member'] as const;

export type CreditReason = 'matching_gift' | 'solicited' | 'household' | 'other';

export const CREDIT_REASONS: readonly { value: CreditReason; label: string }[] = [
  { value: 'matching_gift', label: 'Matching gift' },
  { value: 'solicited', label: 'Solicited the gift' },
  { value: 'household', label: 'Household member' },
  { value: 'other', label: 'Other' },
] as const;

/** One gift, reduced to what a rollup needs. */
export interface HouseholdGift {
  id: string;
  amount: number;
  date: string | null;
}

/** A directory donor aggregate, reduced to what a rollup needs. */
export interface HouseholdDonor {
  /** The donor_key: normalized email, else `name:<name>`, else a crm_ key. */
  id: string;
  name: string;
  email: string;
  totalGiven: number;
  giftCount: number;
  lastGift: string | null;
  donationIds: string[];
}

/**
 * The loose shapes the two upstream sources actually hand over. `useDonorList`
 * and the donations query are both untyped at their boundary, so the adapters
 * below coerce rather than cast, and the tests pin that coercion.
 */
export interface DirectoryDonorLike {
  id?: unknown;
  name?: unknown;
  email?: unknown;
  totalGiven?: unknown;
  giftCount?: unknown;
  lastGift?: unknown;
  donationIds?: unknown;
}

export interface DonationLike {
  id?: unknown;
  amount?: unknown;
  received_date?: unknown;
  created_at?: unknown;
}

export interface HouseholdMemberInput {
  id: string;
  household_id: string;
  donor_key: string;
  member_role: string;
}

export interface SoftCreditInput {
  id: string;
  donation_id: string;
  donor_key: string;
  amount: number | null;
  credit_reason: string;
  created_at?: string;
}

export interface HouseholdInput {
  id: string;
  name: string;
  primary_donor_key: string | null;
}

export interface HouseholdMemberView {
  memberRowId: string;
  donorKey: string;
  role: MemberRole;
  isPrimary: boolean;
  /** Null when the membership names a donor the directory cannot see. */
  donor: HouseholdDonor | null;
}

export interface HouseholdRollup {
  id: string;
  name: string;
  primaryDonorKey: string | null;
  members: HouseholdMemberView[];
  memberCount: number;
  /** Gifts actually recorded to members, each donation counted once. */
  recordedTotal: number;
  recordedGiftCount: number;
  lastGiftAt: string | null;
  /** Attribution on gifts recorded elsewhere. Never part of recordedTotal. */
  softCreditedTotal: number;
  softCreditCount: number;
  /** Credits skipped because the household already records that gift. */
  alreadyCountedCreditCount: number;
  /** Credits whose gift is not in the loaded set, so no amount can be stated. */
  unknownAmountCreditCount: number;
}

export type DirectoryEntry =
  | { kind: 'household'; key: string; household: HouseholdRollup }
  | { kind: 'donor'; key: string; donor: HouseholdDonor };

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(str(v));
  return Number.isFinite(n) ? n : 0;
};
const dateOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

export function toHouseholdDonor(d: DirectoryDonorLike): HouseholdDonor {
  return {
    id: str(d.id),
    name: str(d.name),
    email: str(d.email),
    totalGiven: num(d.totalGiven),
    giftCount: Math.trunc(num(d.giftCount)),
    lastGift: dateOrNull(d.lastGift),
    donationIds: Array.isArray(d.donationIds) ? d.donationIds.map(str).filter(Boolean) : [],
  };
}

/**
 * Index the org's gifts by id. `received_date` is the day the gift arrived;
 * `created_at` is the day the row was inserted, which for imported history is
 * the import date. The directory already learned this the hard way, so the
 * fallback order matches `useDonorList`.
 */
export function indexGifts(donations: DonationLike[]): Map<string, HouseholdGift> {
  const map = new Map<string, HouseholdGift>();
  for (const d of donations || []) {
    const id = str(d.id);
    if (!id) continue;
    map.set(id, {
      id,
      amount: num(d.amount),
      date: dateOrNull(d.received_date) ?? dateOrNull(d.created_at),
    });
  }
  return map;
}

const asRole = (v: string): MemberRole => (v === 'primary' || v === 'spouse' ? v : 'member');

/** Primary first, then spouse, then everyone else, each group alphabetical. */
const ROLE_ORDER: Record<MemberRole, number> = { primary: 0, spouse: 1, member: 2 };

function sortMembers(a: HouseholdMemberView, b: HouseholdMemberView): number {
  if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
  if (ROLE_ORDER[a.role] !== ROLE_ORDER[b.role]) return ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
  return (a.donor?.name || a.donorKey).localeCompare(b.donor?.name || b.donorKey);
}

const laterOf = (a: string | null, b: string | null): string | null => {
  if (!a) return b;
  if (!b) return a;
  return new Date(b) > new Date(a) ? b : a;
};

export interface RollupInput {
  households: HouseholdInput[];
  members: HouseholdMemberInput[];
  softCredits: SoftCreditInput[];
  donorsByKey: Map<string, HouseholdDonor>;
  gifts: Map<string, HouseholdGift>;
}

/** Roll one household up from its full membership. See the header for the rules. */
export function rollUpHousehold(
  household: HouseholdInput,
  memberRows: HouseholdMemberInput[],
  input: RollupInput,
): HouseholdRollup {
  const { donorsByKey, gifts, softCredits } = input;
  const memberKeys = new Set(memberRows.map((m) => m.donor_key));

  const members: HouseholdMemberView[] = memberRows
    .map((m) => ({
      memberRowId: m.id,
      donorKey: m.donor_key,
      role: asRole(m.member_role),
      isPrimary: household.primary_donor_key === m.donor_key,
      donor: donorsByKey.get(m.donor_key) ?? null,
    }))
    .sort(sortMembers);

  // Rule 1: union donation ids, so a gift shared by two member aggregates is
  // summed once rather than once per member.
  const recordedGiftIds = new Set<string>();
  for (const m of members) {
    for (const id of m.donor?.donationIds ?? []) recordedGiftIds.add(id);
  }

  let recordedTotal = 0;
  let lastGiftAt: string | null = null;
  for (const id of recordedGiftIds) {
    const gift = gifts.get(id);
    if (!gift) continue;
    recordedTotal += gift.amount;
    lastGiftAt = laterOf(lastGiftAt, gift.date);
  }

  // Rule 2: a credit for a gift the household already records adds nothing.
  const creditedGiftIds = new Set<string>();
  let softCreditedTotal = 0;
  let softCreditCount = 0;
  let alreadyCountedCreditCount = 0;
  let unknownAmountCreditCount = 0;

  for (const credit of softCredits) {
    if (!memberKeys.has(credit.donor_key)) continue;
    softCreditCount += 1;
    if (recordedGiftIds.has(credit.donation_id)) {
      alreadyCountedCreditCount += 1;
      continue;
    }
    if (creditedGiftIds.has(credit.donation_id)) {
      alreadyCountedCreditCount += 1;
      continue;
    }
    creditedGiftIds.add(credit.donation_id);
    if (credit.amount != null) {
      softCreditedTotal += credit.amount;
      continue;
    }
    const gift = gifts.get(credit.donation_id);
    if (!gift) {
      unknownAmountCreditCount += 1;
      continue;
    }
    softCreditedTotal += gift.amount;
  }

  return {
    id: household.id,
    name: household.name,
    primaryDonorKey: household.primary_donor_key,
    members,
    memberCount: members.length,
    recordedTotal,
    recordedGiftCount: recordedGiftIds.size,
    lastGiftAt,
    softCreditedTotal,
    softCreditCount,
    alreadyCountedCreditCount,
    unknownAmountCreditCount,
  };
}

/** recordedTotal plus attribution. Only ever rendered with a label saying so. */
export const attributedTotal = (h: HouseholdRollup): number =>
  h.recordedTotal + h.softCreditedTotal;

/**
 * Collapse a visible donor list into directory entries: one entry per household
 * that has at least one visible member, plus one entry per ungrouped donor.
 * Rollups use the FULL membership; visibility only decides which rows render.
 */
export function buildDirectoryEntries(
  visibleDonors: HouseholdDonor[],
  input: RollupInput,
): DirectoryEntry[] {
  const membersByHousehold = new Map<string, HouseholdMemberInput[]>();
  const householdIdByDonorKey = new Map<string, string>();
  for (const m of input.members) {
    const list = membersByHousehold.get(m.household_id);
    if (list) list.push(m);
    else membersByHousehold.set(m.household_id, [m]);
    householdIdByDonorKey.set(m.donor_key, m.household_id);
  }

  const entries: DirectoryEntry[] = [];
  const emittedHouseholds = new Set<string>();

  for (const donor of visibleDonors) {
    const householdId = householdIdByDonorKey.get(donor.id);
    if (!householdId) {
      entries.push({ kind: 'donor', key: donor.id, donor });
      continue;
    }
    if (emittedHouseholds.has(householdId)) continue;
    const household = input.households.find((h) => h.id === householdId);
    if (!household) {
      entries.push({ kind: 'donor', key: donor.id, donor });
      continue;
    }
    emittedHouseholds.add(householdId);
    entries.push({
      kind: 'household',
      key: householdId,
      household: rollUpHousehold(household, membersByHousehold.get(householdId) ?? [], input),
    });
  }

  return entries;
}

export type EntrySort = 'name' | 'total' | 'last';

const entryName = (e: DirectoryEntry): string =>
  e.kind === 'household' ? e.household.name : e.donor.name || e.donor.email;
const entryTotal = (e: DirectoryEntry): number =>
  e.kind === 'household' ? e.household.recordedTotal : e.donor.totalGiven;
const entryLast = (e: DirectoryEntry): number => {
  const v = e.kind === 'household' ? e.household.lastGiftAt : e.donor.lastGift;
  return v ? new Date(v).getTime() : 0;
};

/** Sort entries by the same three columns the ungrouped directory offers. */
export function sortEntries(
  entries: DirectoryEntry[],
  sortBy: string,
  sortDir: string,
): DirectoryEntry[] {
  const dir = sortDir === 'asc' ? 1 : -1;
  const sorted = [...entries];
  sorted.sort((a, b) => {
    if (sortBy === 'name') return entryName(a).localeCompare(entryName(b)) * dir;
    if (sortBy === 'last') return (entryLast(a) - entryLast(b)) * dir;
    return (entryTotal(a) - entryTotal(b)) * dir;
  });
  return sorted;
}
