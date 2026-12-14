/**
 * Pure rollups for Financials composition (donations, grants, funds).
 * No React — safe for unit tests.
 */

import { awardedAmountOf } from '@lib/grantAwardedAmount';

export type DonationLike = {
  amount?: number | string | null;
  status?: string | null;
  program_id?: string | null;
  campaign?: string | null;
  fund?: string | null;
  fund_id?: string | null;
};

export type FundLike = {
  id?: string | null;
  name?: string | null;
  type?: string | null;
  balance?: number | string | null;
};

export type GrantLike = {
  id?: string | null;
  title?: string | null;
  status?: string | null;
  /** Only application rows carry this; `nonprofit_grants` rows never do. See `awardedAmountOf`. */
  amount_awarded?: number | string | null;
  amount_requested?: number | string | null;
};

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '0'));
  return Number.isFinite(n) ? n : 0;
};

const isCompletedDonation = (d: DonationLike) =>
  !d.status || String(d.status).toLowerCase() === 'completed';

const normalizeFundType = (fund: FundLike | undefined): string | null => {
  const t = String(fund?.type || '').toLowerCase();
  if (t === 'unrestricted') return 'unrestricted';
  if (t === 'temporarily') return 'temporarily';
  if (t === 'permanently') return 'permanently';
  return null;
};

function classifyDonationRestriction(
  row: DonationLike,
  fundById: Map<string, FundLike>,
): 'unrestricted' | 'temporarily' | 'permanently' | 'unknown' {
  const fid = row.fund_id ? String(row.fund_id) : '';
  if (fid && fundById.has(fid)) {
    const ft = normalizeFundType(fundById.get(fid));
    if (ft === 'unrestricted') return 'unrestricted';
    if (ft === 'temporarily') return 'temporarily';
    if (ft === 'permanently') return 'permanently';
  }
  const raw = `${row.fund || ''}`.toLowerCase();
  if (/permanent|endowment/.test(raw)) return 'permanently';
  if (/temporar|time.restrict|purpose.restrict/.test(raw)) return 'temporarily';
  if (/unrestricted|general|operating/.test(raw)) return 'unrestricted';
  return 'unknown';
}

export type NamedAmount = { key: string; label: string; amount: number };

export type FinancialCompositionRollup = {
  byCampaign: NamedAmount[];
  byProgram: NamedAmount[];
  donationRestriction: {
    unrestricted: number;
    temporarilyRestricted: number;
    permanentlyRestricted: number;
    unknown: number;
  };
  grants: {
    awarded: number;
    pending: number;
    requested: number;
    count: number;
  };
};

export type BuildCompositionInput = {
  donations: DonationLike[];
  grants: GrantLike[];
  funds?: FundLike[];
  programLabels?: Record<string, string>;
};

export function buildFinancialCompositionRollup(
  input: BuildCompositionInput,
): FinancialCompositionRollup {
  const donations = (input.donations || []).filter(isCompletedDonation);
  const grants = input.grants || [];
  const fundRows = input.funds || [];
  const fundById = new Map<string, FundLike>();
  fundRows.forEach((f) => {
    if (f?.id) fundById.set(String(f.id), f);
  });

  const campaignMap = new Map<string, number>();
  const programMap = new Map<string, number>();
  let unrestricted = 0;
  let temporarilyRestricted = 0;
  let permanentlyRestricted = 0;
  let unknown = 0;

  const labels = input.programLabels || {};

  for (const d of donations) {
    const amt = num(d.amount);
    const camp = (d.campaign && String(d.campaign).trim()) || '';
    const campKey = camp || 'Unattributed campaign';
    campaignMap.set(campKey, (campaignMap.get(campKey) || 0) + amt);

    const pid = d.program_id ? String(d.program_id) : '';
    const progKey = pid || 'unassigned';
    programMap.set(progKey, (programMap.get(progKey) || 0) + amt);

    const bucket = classifyDonationRestriction(d, fundById);
    if (bucket === 'unrestricted') unrestricted += amt;
    else if (bucket === 'temporarily') temporarilyRestricted += amt;
    else if (bucket === 'permanently') permanentlyRestricted += amt;
    else unknown += amt;
  }

  const byCampaign: NamedAmount[] = Array.from(campaignMap.entries())
    .map(([key, amount]) => ({ key, label: key, amount }))
    .sort((a, b) => b.amount - a.amount);

  const byProgram: NamedAmount[] = Array.from(programMap.entries())
    .map(([key, amount]) => ({
      key,
      label:
        key === 'unassigned' ? 'Unassigned program' : labels[key] || `Program ${key.slice(0, 8)}…`,
      amount,
    }))
    .sort((a, b) => b.amount - a.amount);

  let awarded = 0;
  let pending = 0;
  let requested = 0;
  for (const g of grants) {
    const st = String(g.status || '').toLowerCase();
    // `nonprofit_grants` rows have no amount_awarded: an awarded grant is worth
    // its amount_requested. awardedAmountOf carries the rule.
    awarded += awardedAmountOf(g);
    requested += num(g.amount_requested);
    if (st === 'pending' || st === 'submitted')
      pending += num(g.amount_requested || g.amount_awarded);
  }

  return {
    byCampaign,
    byProgram,
    donationRestriction: {
      unrestricted,
      temporarilyRestricted,
      permanentlyRestricted,
      unknown,
    },
    grants: {
      awarded,
      pending,
      requested,
      count: grants.length,
    },
  };
}
