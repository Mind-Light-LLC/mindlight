/**
 * Propose a functional and fund class for one account, and say WHY.
 *
 * Slice 2 of the mapping plan. A keyword classifier already existed inside
 * QuickBooksAdapter; this makes it honest rather than replacing it.
 *
 * The defect it fixes is a single line. `deriveFunctionType` ended with:
 *
 *     // Default: a program/mission-delivery expense.
 *     return 'program';
 *
 * So any expense account matching no keyword was silently recorded as PROGRAM.
 * That is the exact ratio funders and charity raters judge a nonprofit on, and
 * it was being inflated by default, stored identically to a class a finance lead
 * had actually confirmed. Nothing downstream could tell the two apart.
 *
 * The fix is not to stop guessing. A guess is genuinely useful, and refusing to
 * guess would leave every org at zero coverage. The fix is that a guess must
 * ARRIVE AS A GUESS: `source: 'phil_proposed'`, a rationale a human can argue
 * with, and a confidence that sorts the weakest ones to the top of the queue.
 *
 * PURE. No I/O, no provider client.
 */

export type FunctionType = 'program' | 'management' | 'fundraising';
export type FundType = 'restricted' | 'unrestricted';

export interface AccountInput {
  Name?: string | null;
  FullyQualifiedName?: string | null;
  AccountType?: string | null;
  AccountSubType?: string | null;
}

export interface ClassificationProposal {
  functionType: FunctionType | null;
  fundType: FundType;
  /** Always 'phil_proposed' here. Only a human writing through the UI may confirm. */
  source: 'phil_proposed';
  /** Plain sentence shown next to the account in Revenue > Mappings. */
  rationale: string;
  /** 'low' means the default fired and no evidence supported it. */
  confidence: 'high' | 'low';
}

/**
 * Exported so the Financial Edge classifier reads the same words. Two keyword
 * lists that drift apart would classify the same expense differently depending
 * on which ledger it arrived from.
 */
export const FUNDRAISING = [
  'fundrais',
  'development',
  'donor',
  'grant writing',
  'special event',
  'campaign',
];

export const MANAGEMENT = [
  'admin',
  'management',
  'general',
  'office',
  'overhead',
  'governance',
  'legal',
  'accounting',
  'audit',
  'insurance',
  'bank charge',
  'board',
];

/** Only expense-like accounts carry a functional class. */
export function isExpenseLike(accountType: string | null | undefined): boolean {
  const t = (accountType ?? '').toLowerCase();
  return t.includes('expense') || t === 'cost of goods sold';
}

const haystack = (a: AccountInput) =>
  `${a.Name ?? ''} ${a.FullyQualifiedName ?? ''} ${a.AccountSubType ?? ''}`.toLowerCase();

const firstHit = (hay: string, needles: readonly string[]) =>
  needles.find((n) => hay.includes(n)) ?? null;

export function proposeClassification(account: AccountInput): ClassificationProposal {
  const hay = haystack(account);

  // "unrestricted" CONTAINS "restricted", so the negative case is checked first.
  // Same trap as the pledge conditionality mapper.
  const unrestricted = hay.includes('unrestricted');
  const restrictedHit = !unrestricted && hay.includes('restricted');
  const fundType: FundType = restrictedHit ? 'restricted' : 'unrestricted';

  if (!isExpenseLike(account.AccountType)) {
    return {
      functionType: null,
      fundType,
      source: 'phil_proposed',
      rationale: `${account.AccountType || 'This account'} is not an expense account, so it carries no functional class.`,
      // Not a guess at all: a non-expense account genuinely owes no class.
      confidence: 'high',
    };
  }

  const fr = firstHit(hay, FUNDRAISING);
  if (fr) {
    return {
      functionType: 'fundraising',
      fundType,
      source: 'phil_proposed',
      rationale: `Named "${fr}", which usually means fundraising.`,
      confidence: 'high',
    };
  }

  const mg = firstHit(hay, MANAGEMENT);
  if (mg) {
    return {
      functionType: 'management',
      fundType,
      source: 'phil_proposed',
      rationale: `Named "${mg}", which usually means management and general.`,
      confidence: 'high',
    };
  }

  // The load-bearing change. Still proposes program, because refusing to guess
  // would leave every org at zero coverage and a program expense IS the most
  // common case. But it says so, and it is LOW confidence, so Revenue > Mappings
  // sorts it to the top of the queue instead of burying it among confirmed rows.
  return {
    functionType: 'program',
    fundType,
    source: 'phil_proposed',
    rationale:
      'No fundraising or admin signal in the name, so this is assumed to be program spending. Worth checking: assuming program inflates your program ratio.',
    confidence: 'low',
  };
}

/** Weakest first, so the queue starts where a human adds the most value. */
export function sortByNeedsAttention<T extends { confidence: 'high' | 'low' }>(rows: T[]): T[] {
  return [...rows].sort((a, b) =>
    a.confidence === b.confidence ? 0 : a.confidence === 'low' ? -1 : 1,
  );
}
