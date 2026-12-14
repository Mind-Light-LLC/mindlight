/**
 * Trial balance -> Statement of Financial Position.
 *
 * Pure. Takes the account-level debits and credits we read from the org's own
 * accounting system, crossed with the chart-of-accounts classification, and
 * folds them into balance sheet lines.
 *
 * The rule that shapes this file: a figure we cannot support is never printed.
 * An unbalanced period produces no statement at all, and an account we could
 * not classify is reported as a gap rather than quietly dropped or quietly
 * bucketed. A balance sheet that silently omits an account still balances,
 * which is exactly what makes the omission dangerous.
 */

/** Half a cent. Float accumulation is not a break; anything larger is. */
export const BALANCE_TOLERANCE = 0.005;

/** QuickBooks AccountType values, normalised to the five statement sections. */
export type StatementSection = 'asset' | 'liability' | 'net_assets' | 'revenue' | 'expense';

export interface TrialBalanceLineLike {
  account_external_id: string;
  account_name: string | null;
  debit: number | string | null;
  credit: number | string | null;
  /** Joined from chart_of_accounts. Null when the account has not synced. */
  account_type?: string | null;
  fund_type?: string | null;
}

export interface StatementLine {
  accountId: string;
  label: string;
  /** Signed in the direction the section reads: assets positive as debits. */
  amount: number;
}

export interface StatementSectionResult {
  section: StatementSection;
  label: string;
  lines: StatementLine[];
  total: number;
}

export interface FinancialActivity {
  revenue: StatementSectionResult;
  expenses: StatementSectionResult;
  /** Revenue less expenses for the period. */
  changeInNetAssets: number;
}

export interface FinancialPosition {
  assets: StatementSectionResult;
  liabilities: StatementSectionResult;
  netAssets: StatementSectionResult;
  /** Statement of Activities for the same trial balance period. */
  activity: FinancialActivity;
  totalAssets: number;
  totalLiabilitiesAndNetAssets: number;
  /** Assets equal liabilities plus net assets. The statement's own check. */
  balances: boolean;
  /** Debits equal credits across the whole trial balance. */
  trialBalanceBalances: boolean;
  totalDebit: number;
  totalCredit: number;
  /** Stated plainly, in the voice of the provenance layer. */
  gaps: string[];
  /** False when nothing may be derived. The UI must show gaps, not figures. */
  derivable: boolean;
}

const num = (v: number | string | null | undefined): number => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : (v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Map a provider AccountType onto a statement section.
 *
 * QuickBooks' classification vocabulary is wider than the five sections a
 * balance sheet needs, so this is a deliberate narrowing. Anything unrecognised
 * returns null and becomes a stated gap: guessing a section for an account we
 * do not understand is how a balance sheet silently goes wrong.
 */
export function sectionForAccountType(
  accountType: string | null | undefined,
): StatementSection | null {
  const t = (accountType ?? '').trim().toLowerCase();
  if (!t) return null;
  if (/(^|\b)(bank|other current asset|fixed asset|other asset|accounts receivable)/.test(t))
    return 'asset';
  if (
    /(^|\b)(accounts payable|credit card|other current liability|long term liability|liability)/.test(
      t,
    )
  )
    return 'liability';
  if (/(^|\b)(equity|net asset)/.test(t)) return 'net_assets';
  if (/(^|\b)(income|other income|revenue)/.test(t)) return 'revenue';
  if (/(^|\b)(expense|other expense|cost of goods sold)/.test(t)) return 'expense';
  return null;
}

const SECTION_LABEL: Record<StatementSection, string> = {
  asset: 'Assets',
  liability: 'Liabilities',
  net_assets: 'Net assets',
  revenue: 'Revenue',
  expense: 'Expenses',
};

/**
 * Natural balance per section. Assets and expenses carry debit balances;
 * liabilities, net assets and revenue carry credit balances. Signing by
 * section rather than by raw debit-minus-credit is what lets a contra account
 * (accumulated depreciation, say) reduce its section instead of flipping it.
 */
function signedAmount(section: StatementSection, debit: number, credit: number): number {
  return section === 'asset' || section === 'expense' ? debit - credit : credit - debit;
}

export function buildFinancialPosition(lines: readonly TrialBalanceLineLike[]): FinancialPosition {
  const gaps: string[] = [];
  const buckets: Record<StatementSection, StatementLine[]> = {
    asset: [],
    liability: [],
    net_assets: [],
    revenue: [],
    expense: [],
  };

  let totalDebit = 0;
  let totalCredit = 0;
  let unclassified = 0;

  for (const line of lines) {
    const debit = num(line.debit);
    const credit = num(line.credit);
    totalDebit += debit;
    totalCredit += credit;

    const section = sectionForAccountType(line.account_type);
    if (!section) {
      unclassified += 1;
      continue;
    }
    buckets[section].push({
      accountId: line.account_external_id,
      label: line.account_name ?? line.account_external_id,
      amount: round2(signedAmount(section, debit, credit)),
    });
  }

  totalDebit = round2(totalDebit);
  totalCredit = round2(totalCredit);
  const trialBalanceBalances = Math.abs(totalDebit - totalCredit) < BALANCE_TOLERANCE;

  if (lines.length === 0) {
    gaps.push(
      'No trial balance has been synced for this period yet, so there is nothing to build a statement from.',
    );
  }

  if (!trialBalanceBalances && lines.length > 0) {
    gaps.push(
      `The trial balance does not balance: debits ${totalDebit.toFixed(2)} against credits ` +
        `${totalCredit.toFixed(2)}. No statement can be derived from it until that is resolved ` +
        'in your accounting system.',
    );
  }

  if (unclassified > 0) {
    gaps.push(
      `${unclassified} account(s) could not be placed on the statement because their type has not ` +
        'synced from your chart of accounts. They are excluded, which means the totals below are ' +
        'incomplete rather than merely rounded. Resync the chart of accounts.',
    );
  }

  const section = (s: StatementSection): StatementSectionResult => {
    const ls = buckets[s].slice().sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    return {
      section: s,
      label: SECTION_LABEL[s],
      lines: ls,
      total: round2(ls.reduce((sum, l) => sum + l.amount, 0)),
    };
  };

  const assets = section('asset');
  const liabilities = section('liability');
  const netAssetsBase = section('net_assets');

  // Revenue less expenses for the period has not been closed into net assets by
  // the provider mid-year, so it has to be folded in here or the sheet will not
  // balance. Naming it explicitly keeps the derivation legible on the statement.
  const revenue = section('revenue');
  const expenses = section('expense');
  const surplus = round2(revenue.total - expenses.total);

  const netAssets: StatementSectionResult = {
    section: 'net_assets',
    label: 'Net assets',
    lines:
      surplus !== 0
        ? [
            ...netAssetsBase.lines,
            { accountId: '__surplus', label: 'Change in net assets, this period', amount: surplus },
          ]
        : netAssetsBase.lines,
    total: round2(netAssetsBase.total + surplus),
  };

  const activity: FinancialActivity = {
    revenue,
    expenses,
    changeInNetAssets: surplus,
  };

  const totalAssets = assets.total;
  const totalLiabilitiesAndNetAssets = round2(liabilities.total + netAssets.total);
  const balances = Math.abs(totalAssets - totalLiabilitiesAndNetAssets) < BALANCE_TOLERANCE;

  if (trialBalanceBalances && lines.length > 0 && !balances && unclassified === 0) {
    gaps.push(
      `Assets of ${totalAssets.toFixed(2)} do not equal liabilities plus net assets of ` +
        `${totalLiabilitiesAndNetAssets.toFixed(2)}. The trial balance itself balances, so this is a ` +
        'classification problem rather than a bookkeeping one.',
    );
  }

  return {
    assets,
    liabilities,
    netAssets,
    activity,
    totalAssets,
    totalLiabilitiesAndNetAssets,
    balances,
    trialBalanceBalances,
    totalDebit,
    totalCredit,
    gaps,
    // Nothing is derivable from an empty or unbalanced trial balance. The UI
    // shows the gaps instead of a set of numbers nobody should act on.
    derivable: lines.length > 0 && trialBalanceBalances,
  };
}
