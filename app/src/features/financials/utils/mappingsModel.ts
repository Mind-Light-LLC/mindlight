/**
 * The mappings an organisation owns, and which of them still need a human.
 *
 * Pure. No I/O. The rule the whole surface follows: classify the thing that is
 * STABLE (about 40 accounts, a handful of funds), not the thing that is
 * numerous (thousands of transactions). A nonprofit confirms a mapping once and
 * it propagates by join, instead of tagging money forever.
 */

export type FunctionType = 'program' | 'management' | 'fundraising';
export type FundType = 'restricted' | 'unrestricted';
export type ClassificationSource = 'provider' | 'phil_proposed' | 'human_confirmed';

export interface AccountRow {
  id: string;
  /** The provider's account name. Column is `name`, NOT `account_name`. */
  name: string | null;
  account_type: string | null;
  account_sub_type?: string | null;
  function_type: string | null;
  fund_type: string | null;
  classification_source?: string | null;
  classification_rationale?: string | null;
}

export interface MappingRow {
  id: string;
  label: string;
  detail: string;
  functionType: FunctionType | null;
  fundType: FundType | null;
  /** Phil guessed and nobody has agreed yet. */
  needsConfirmation: boolean;
  /** No functional class at all, and the account type implies it should have one. */
  unclassified: boolean;
  rationale: string | null;
}

/**
 * Only expense-like accounts carry a functional class. An income, asset or
 * liability account with a null function_type is CORRECT, not a gap, and
 * flagging it would bury the real gaps in noise.
 */
const EXPENSE_LIKE = /expense|cost of goods|cogs/i;

export function expectsFunctionType(accountType: string | null | undefined): boolean {
  return EXPENSE_LIKE.test(accountType ?? '');
}

const asFunction = (v: string | null | undefined): FunctionType | null =>
  v === 'program' || v === 'management' || v === 'fundraising' ? v : null;

const asFund = (v: string | null | undefined): FundType | null =>
  v === 'restricted' || v === 'unrestricted' ? v : null;

export function toMappingRow(a: AccountRow): MappingRow {
  const functionType = asFunction(a.function_type);
  return {
    id: a.id,
    label: a.name?.trim() || 'Unnamed account',
    detail: [a.account_type, a.account_sub_type].filter(Boolean).join(' / ') || 'No type',
    functionType,
    fundType: asFund(a.fund_type),
    // "Phil proposed" is not "a human agreed". Treating the two as the same is
    // how an inferred 990 becomes an asserted one.
    needsConfirmation: a.classification_source === 'phil_proposed',
    unclassified: functionType === null && expectsFunctionType(a.account_type),
    rationale: a.classification_rationale?.trim() || null,
  };
}

export interface MappingsSummary {
  rows: MappingRow[];
  /** Rows a human must look at: unclassified expense accounts, or Phil's unconfirmed guesses. */
  needsDecision: MappingRow[];
  confirmedCount: number;
  /** Share of expense-like accounts carrying a functional class, 0..1. */
  coverage: number;
}

export function buildMappingsSummary(accounts: readonly AccountRow[] | null | undefined) {
  const rows = (accounts ?? []).map(toMappingRow);
  const needsDecision = rows.filter((r) => r.unclassified || r.needsConfirmation);
  const expected = rows.filter((r) => r.unclassified || r.functionType !== null);
  const classified = expected.filter((r) => r.functionType !== null).length;

  return {
    rows,
    needsDecision,
    confirmedCount: rows.filter((r) => !r.needsConfirmation && r.functionType !== null).length,
    // No accounts is 0 coverage, NOT 100. An empty chart of accounts must never
    // read as "fully mapped"; that is the failure this whole surface exists to
    // make visible.
    coverage: expected.length === 0 ? 0 : classified / expected.length,
  } satisfies MappingsSummary;
}
