/**
 * How the organization classifies and releases restricted net assets.
 *
 * Two rules, both of them errors an auditor finds and an organization rarely
 * catches on its own:
 *
 * 1. A board designation is not a donor restriction. Money the board set aside
 *    is money the board can un-set aside, so it belongs in net assets WITHOUT
 *    donor restrictions no matter what the fund is called. Reporting it the
 *    other way overstates how constrained the organization is, which is the
 *    direction that makes a balance sheet look worse than it is and a funder
 *    ask why the reserves cannot be spent.
 *
 * 2. A restriction that has run out has to be released in the period it lapsed,
 *    not whenever someone notices. A balance still sitting under an expired
 *    restriction is a reclassification the organization already owes.
 */

import { AUTHORITIES } from './authorities.ts';
import { dayOf, namesOf, usd } from './format.ts';
import type { Evidence, Obligation } from './types.ts';

export type FundRow = {
  id: string;
  name: string;
  balance: number;
  /** 'unrestricted' | 'temporarily' | 'permanently', or null. */
  restriction_type: string | null;
  /** 'without_donor_restrictions' | 'with_donor_restrictions', or null. */
  net_asset_class: string | null;
  is_board_designated: boolean;
  expires_at: string | null;
  status: string;
};

export type FundClassificationInput = {
  /** null when no fund-accounting source is wired. */
  funds: FundRow[] | null;
  asOf: Date;
};

const activeFunds = (funds: FundRow[]): FundRow[] => funds.filter((f) => f.status !== 'archived');

function netAssetClassification(input: FundClassificationInput): Obligation {
  const base = {
    id: 'restricted-funds.net-asset-classification',
    domain: 'restricted-funds' as const,
    title: 'Funds classified by donor restriction, not board intent',
    authority: AUTHORITIES.netAssetClassification,
    dueAt: null,
  };
  const noSource = {
    ...base,
    status: 'unknown' as const,
    severity: null,
    evidence: [],
    remedy: {
      action: 'connect-source' as const,
      label: 'Set up fund accounting',
      target: 'financials',
    },
  };

  if (!input.funds) {
    return {
      ...noSource,
      finding: 'We hold no fund records, so we cannot check how your net assets are classified.',
    };
  }

  const active = activeFunds(input.funds);
  if (active.length === 0) {
    return { ...noSource, finding: 'No active funds to classify yet.' };
  }

  const misclassified = active.filter(
    (f) => f.is_board_designated && f.net_asset_class === 'with_donor_restrictions',
  );
  const evidence: Evidence[] = [
    { label: 'Active funds checked', value: String(active.length), source: 'financials' },
  ];

  const unclassified = active.filter((f) => f.net_asset_class === null);

  if (misclassified.length === 0 && unclassified.length === 0) {
    return {
      ...base,
      status: 'met',
      severity: null,
      finding:
        'Every fund carries a net asset class, and no board designation is reported as a donor restriction.',
      evidence,
      remedy: null,
    };
  }

  /**
   * Found by running this rule against live data. The demo organization holds
   * two funds, one of them named "Youth Education (Restricted)", and NEITHER
   * carries a net_asset_class. The rule reported "met", because it only ever
   * looked for the specific board-designated error and read the absence of any
   * classification as the absence of a problem.
   *
   * That is the exact false green this engine exists to prevent, and it hid in
   * the one rule whose docblock claims to catch a classification mistake. An
   * unclassified fund cannot be reported on Part X at all, so it is unknown:
   * not a pass, and not a violation either, because nobody has said anything
   * wrong yet.
   */
  if (misclassified.length === 0) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: `${unclassified.length} of your ${active.length} funds ${unclassified.length === 1 ? 'has' : 'have'} no net asset class recorded, so we cannot tell whether donor restrictions are being reported correctly.`,
      evidence: [
        ...evidence,
        {
          label: 'Unclassified',
          value: namesOf(unclassified.map((f) => f.name)),
          source: 'financials',
        },
      ],
      remedy: { action: 'reclassify-fund', label: 'Classify these funds', target: 'financials' },
    };
  }

  const isOne = misclassified.length === 1;
  return {
    ...base,
    status: 'unmet',
    severity: 'high',
    finding: `${misclassified.length} board-designated ${isOne ? 'fund is' : 'funds are'} classified as donor restricted. A board can set money aside and a board can un-set it, so those balances belong in net assets without donor restrictions.`,
    evidence: [
      ...evidence,
      {
        label: 'Reclassify',
        value: namesOf(misclassified.map((f) => f.name)),
        source: 'financials',
      },
    ],
    remedy: { action: 'reclassify-fund', label: 'Reclassify these funds', target: 'financials' },
  };
}

function expiredRestrictions(input: FundClassificationInput): Obligation {
  const base = {
    id: 'restricted-funds.expired-restrictions',
    domain: 'restricted-funds' as const,
    title: 'Lapsed restrictions released',
    authority: AUTHORITIES.restrictionRelease,
    dueAt: null,
  };

  if (!input.funds) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: 'We hold no fund records, so we cannot check for restrictions that have run out.',
      evidence: [],
      remedy: { action: 'connect-source', label: 'Set up fund accounting', target: 'financials' },
    };
  }

  const dated = activeFunds(input.funds).filter((f) => f.expires_at);
  if (dated.length === 0) {
    return {
      ...base,
      status: 'unknown',
      severity: null,
      finding: 'No fund carries a restriction end date, so there is nothing to release.',
      evidence: [],
      remedy: {
        action: 'connect-source',
        label: 'Record restriction end dates',
        target: 'financials',
      },
    };
  }

  const lapsed = dated.filter((f) => {
    const at = dayOf(f.expires_at);
    return at !== null && at < input.asOf.getTime() && Number(f.balance || 0) > 0;
  });
  const evidence: Evidence[] = [
    { label: 'Time-limited funds checked', value: String(dated.length), source: 'financials' },
  ];

  if (lapsed.length === 0) {
    return {
      ...base,
      status: 'met',
      severity: null,
      finding: 'No time-limited fund is holding a balance past its restriction end date.',
      evidence,
      remedy: null,
    };
  }

  const held = lapsed.reduce((sum, f) => sum + Number(f.balance || 0), 0);
  const isOne = lapsed.length === 1;
  return {
    ...base,
    status: 'unmet',
    severity: 'medium',
    finding: `${usd(held)} sits in ${lapsed.length} ${isOne ? 'fund whose restriction' : 'funds whose restrictions'} already ended. Those balances should have been reclassified in the period the restriction lapsed.`,
    evidence: [
      ...evidence,
      { label: 'Release', value: namesOf(lapsed.map((f) => f.name)), source: 'financials' },
    ],
    remedy: {
      action: 'release-restriction',
      label: 'Release the lapsed restrictions',
      target: 'financials',
    },
  };
}

/** Both net-asset classification obligations. */
export function evaluateFundClassification(input: FundClassificationInput): Obligation[] {
  return [netAssetClassification(input), expiredRestrictions(input)];
}
