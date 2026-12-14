import type { FigureProvenance, ProvenanceGap, ProvenanceSource } from '@lib/provenance/types';

export interface RunwayProvenanceInput {
  runwayMonths: number;
  cashPosition: number;
  unrestricted: number;
  /** 'fund_ledger' when real funds back the split; 'plaid_proxy' when it is inferred. */
  restrictionSource: 'fund_ledger' | 'plaid_proxy';
  /** The divisor actually used: average monthly burn, falling back to this month's expenses. */
  avgMonthlyBurn: number;
  /** Counts behind each source. Zero is the most informative value here. */
  counts: {
    manualAccounts: number;
    plaidAccounts: number;
    funds: number;
    expenseTransactions: number;
  };
  asOf?: string | null;
  issue?: string | null;
}

const money = (n: number): string =>
  `USD ${Math.round(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

export function buildRunwayProvenance(input: RunwayProvenanceInput): FigureProvenance {
  const { counts } = input;

  // Which numerator the code actually divides. With a real fund ledger the
  // hook divides unrestricted cash; on the plaid_proxy path it still divides
  // total cash, and the gaps below say so.
  const usesUnrestricted = input.restrictionSource === 'fund_ledger';
  const numerator = usesUnrestricted ? input.unrestricted : input.cashPosition;

  const sources: ProvenanceSource[] = [
    {
      label: 'Cash accounts you entered by hand',
      kind: 'manual',
      detail: 'financial_accounts (no linked bank)',
      href: '#financials/funds',
      rowCount: counts.manualAccounts,
    },
    {
      label: 'Bank balances from a linked account',
      kind: 'integration',
      detail: 'Plaid balances',
      href: '#financials/spending',
      rowCount: counts.plaidAccounts,
    },
    {
      label: 'Spending recorded against this organisation',
      kind: 'workspace',
      detail: "financial_transactions where the type is 'expense'",
      href: '#financials/spending',
      rowCount: counts.expenseTransactions,
    },
    {
      label: 'Fund balances, for the restricted split',
      kind: 'workspace',
      detail: 'nonprofit_funds',
      href: '#financials/funds',
      rowCount: counts.funds,
    },
  ];

  const gaps: ProvenanceGap[] = [];
  if (input.issue)
    gaps.push({
      severity: 'blocking',
      statement: input.issue,
      remedy: 'Review the cash accounts in Funds.',
    });

  // The single most important thing this panel can say. With no recorded
  // spending there is no burn rate, so there is no runway, and the honest
  // answer is a question rather than a number.
  if (input.avgMonthlyBurn <= 0) {
    gaps.push({
      severity: 'blocking',
      statement:
        'No spending has been recorded yet, so there is no monthly burn to divide by and runway cannot be worked out.',
      remedy: 'Record what you spent last month, or link the account you spend from.',
    });
  }

  if (counts.manualAccounts === 0 && counts.plaidAccounts === 0) {
    gaps.push({
      severity: 'blocking',
      statement: 'No cash accounts have been entered or linked, so the cash on hand is unknown.',
      remedy: 'Add your accounts and their dated balances in Funds.',
    });
  }

  // With a fund ledger the numerator is already unrestricted, so there is
  // nothing to overstate. On the plaid_proxy path the code still divides total
  // cash, and stating that is the difference between a number a director can
  // defend and one that quietly overstates their position.
  if (!usesUnrestricted && input.unrestricted < input.cashPosition) {
    const overstate = input.cashPosition - input.unrestricted;
    gaps.push({
      severity: 'material',
      statement: `This divides your total cash of ${money(input.cashPosition)}, which includes ${money(overstate)} you are not free to spend. Measured on unrestricted money only, your runway is shorter.`,
      remedy: 'Treat this as an upper bound until runway is moved onto unrestricted funds.',
    });
  }

  if (input.restrictionSource === 'plaid_proxy') {
    gaps.push({
      severity: 'material',
      statement:
        'No funds are set up, so restricted and unrestricted are being guessed from your checking and savings balances rather than read from a fund ledger. A restricted grant sitting in checking is being counted as spendable.',
      remedy: 'Add your funds under Fund Balances and mark which are restricted.',
    });
  }

  if (counts.expenseTransactions > 0 && counts.plaidAccounts === 0) {
    gaps.push({
      severity: 'context',
      statement:
        'Burn is based only on the spending someone recorded here. Anything paid from an account that is not linked, including payroll run elsewhere, is not in this figure.',
      remedy: 'Link the account you pay from so nothing is missed.',
    });
  }

  return {
    id: 'financials.runway',
    label: 'Runway',
    displayValue: input.issue
      ? 'Withheld'
      : input.avgMonthlyBurn > 0
        ? `${input.runwayMonths} months`
        : 'Not set up',
    formula: usesUnrestricted
      ? `Unrestricted cash divided by average monthly spending. Right now that is ${money(numerator)} divided by ${money(input.avgMonthlyBurn)} a month.`
      : `Cash on hand divided by average monthly spending. Right now that is ${money(numerator)} divided by ${money(input.avgMonthlyBurn)} a month.`,
    // Notation states the numerator the code actually divides, which is the
    // whole point of this field: unrestricted cash when a fund ledger backs
    // it, total cash on the proxy path, where the `material` gap above names
    // what that overstates. Writing the honest formula rather than the
    // intended one is what makes the panel worth reading.
    notation: usesUnrestricted
      ? {
          latex: String.raw`\text{runway} = \frac{\text{unrestricted cash}}{\overline{\text{monthly spend}}}`,
          spoken: 'Runway equals unrestricted cash divided by average monthly spend.',
        }
      : {
          latex: String.raw`\text{runway} = \frac{\text{cash on hand}}{\overline{\text{monthly spend}}}`,
          spoken: 'Runway equals cash on hand divided by average monthly spend.',
        },
    sources,
    gaps,
    asOf: input.asOf ?? null,
  };
}

export interface CashPositionProvenanceInput {
  cashPosition: number;
  manualTotal: number;
  linkedTotal: number;
  counts: { manualAccounts: number; plaidAccounts: number };
  asOf?: string | null;
  currency: string | null;
  issue?: string | null;
}

export function buildCashPositionProvenance(input: CashPositionProvenanceInput): FigureProvenance {
  const gaps: ProvenanceGap[] = [];
  const issue =
    input.issue ||
    (input.currency !== 'USD'
      ? 'A cash total needs an explicit, consistent USD currency.'
      : null) ||
    (input.counts.manualAccounts && input.counts.plaidAccounts
      ? 'Manual accounts must be matched to bank accounts before combining their balances.'
      : null);
  if (issue)
    gaps.push({
      severity: 'blocking',
      statement: issue,
      remedy: 'Review the cash accounts in Funds.',
    });

  if (input.counts.manualAccounts === 0 && input.counts.plaidAccounts === 0) {
    gaps.push({
      severity: 'blocking',
      statement:
        'No accounts have been entered or linked, so this is a zero rather than a balance.',
      remedy: 'Add your accounts and their balances in Funds.',
    });
  } else if (input.counts.plaidAccounts === 0) {
    gaps.push({
      severity: 'context',
      statement:
        'Every balance here was typed in by someone on your team. It describes the entered balance date, not the time this page was refreshed.',
      remedy: 'Link an account if you want this to refresh on its own.',
    });
  }

  return {
    id: 'financials.cashPosition',
    label: 'Cash position',
    displayValue: issue ? 'Withheld' : money(input.cashPosition),
    formula: issue
      ? 'A combined cash figure is withheld until the source or currency gap is resolved.'
      : `Recorded ${input.currency ?? 'USD'} balances: ${money(input.manualTotal)} entered by hand plus ${money(input.linkedTotal)} from bank snapshots. Dates describe the balances themselves; refreshing this page does not make them current.`,
    notation: {
      latex: String.raw`\text{cash} = \sum_{i}{\text{manual}_i} + \sum_{j}{\text{linked}_j}`,
      spoken:
        'Cash equals the sum of hand-entered account balances plus the sum of linked account balances.',
    },
    sources: [
      {
        label: 'Cash accounts you entered by hand',
        kind: 'manual',
        detail: 'financial_accounts (no linked bank)',
        href: '#financials/funds',
        rowCount: input.counts.manualAccounts,
      },
      {
        label: 'Bank balances from a linked account',
        kind: 'integration',
        detail: 'Plaid balances',
        href: '#financials/spending',
        rowCount: input.counts.plaidAccounts,
      },
    ],
    gaps,
    asOf: input.asOf ?? null,
  };
}

export interface FundRegisterProvenanceInput {
  unrestricted: number;
  temporarily: number;
  permanently: number;
  /** Rows in `nonprofit_funds`. Zero means the register is empty, not zero money. */
  fundCount: number;
  /** True when transactions carry a fund link, so outflows can be netted. */
  hasLinkedOutflows: boolean;
}

/**
 * Provenance for the named-fund register rollup.
 *
 * Added 2026-08-25 (R6). These three figures went to boards with no way to
 * interrogate them, and they are the ones most likely to be wrong in a
 * direction that matters: a director reading "Without Donor Restrictions" as
 * spendable when the register only records what was GIVEN, never what has since
 * been spent against it, is overstating what they can spend.
 */
export function buildFundRegisterProvenance(input: FundRegisterProvenanceInput): FigureProvenance {
  const total = input.unrestricted + input.temporarily + input.permanently;

  const sources: ProvenanceSource[] = [
    {
      label: 'Funds you set up by hand',
      kind: 'manual',
      detail: 'nonprofit_funds',
      href: '#financials/funds',
      rowCount: input.fundCount,
    },
  ];

  const gaps: ProvenanceGap[] = [];

  if (input.fundCount === 0) {
    gaps.push({
      severity: 'blocking',
      statement:
        'No funds have been set up, so there is no register to roll up and these totals are not answers.',
      remedy: 'Add your funds and mark which carry a donor restriction.',
    });
  }

  // The one a board will act on wrongly if nobody says it.
  if (!input.hasLinkedOutflows && total > 0) {
    gaps.push({
      severity: 'material',
      statement:
        'These are amounts given INTO each fund. No spending is linked to a fund yet, so nothing has been netted out and the remaining balances are upper bounds rather than what is left.',
      remedy: 'Code spend to a fund in Spending, and these become true remaining balances.',
    });
  }

  return {
    id: 'financials.fund_register',
    label: 'Fund register rollup',
    formula:
      'Each named fund added into its restriction class: without donor restrictions, temporarily restricted, permanently restricted.',
    notation: {
      latex: String.raw`B_{c} = \sum_{f \in c}{\text{in}_f} - \sum_{f \in c}{\text{out}_f}`,
      spoken:
        'The balance of a restriction class equals inflows to its funds minus outflows from them.',
    },
    sources,
    gaps,
  };
}
