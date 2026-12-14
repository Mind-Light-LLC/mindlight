import { orgLocalDate } from '@lib/orgLocalDate';

/**
 * Pure domain model for the Grants Discover tab (`UPKEEP-PHIL-GRANT-DISCOVERY-TAB`).
 * Dark by default under D-2026-10-06a until `'grants.discover_tab'` is granted.
 */
export {
  GRANTS_DISCOVER_TAB_CAPABILITY,
  isGrantsDiscoverTabEnabled,
  readCapabilityList,
} from './portfolioNavModel';

export type DiscoverSourceType = 'foundation_990pf' | 'state_portal' | 'federal';
export type DiscoverSourceFilter = 'all' | DiscoverSourceType;
export const DISCOVER_SOURCE_LABELS: Record<DiscoverSourceFilter, string> = {
  all: 'All',
  foundation_990pf: '990-PF Foundations',
  state_portal: 'State Portals',
  federal: 'Federal',
};
const STATES: readonly [string, string][] = [
  ['', 'Any US state'],
  ['CA', 'California'],
  ['NY', 'New York'],
  ['TX', 'Texas'],
  ['WA', 'Washington'],
  ['FL', 'Florida'],
  ['NV', 'Nevada'],
];
export const DISCOVER_STATE_OPTIONS = STATES.map(([value, name]) => ({
  value,
  label: value ? `${name} (${value})` : name,
}));
const STATE_CODES: Record<string, string> = Object.fromEntries(
  STATES.filter(([code]) => code).map(([code, name]) => [name.toLowerCase(), code]),
);

export interface GrantOpportunityMatchInput {
  deadlineIso?: string | null;
  rolling?: boolean | null;
  amountMinUsd?: number | null;
  amountMaxUsd?: number | null;
  requires501c3?: boolean | null;
  geographies?: readonly string[];
  matchPercent?: number | null;
  acceptsUnsolicited?: boolean | null;
}

export interface DiscoverDirectorySource extends GrantOpportunityMatchInput {
  id: string;
  name: string;
  sourceType: DiscoverSourceType;
  portalUrl: string;
  ein: string | null;
  propublicaUrl: string | null;
  geographies: readonly string[];
  focusSummary: string;
  requires501c3: boolean;
}

const FLAG = (v: string): boolean | null => (v === '1' ? true : v === '0' ? false : null);

function parseSourceRow(row: string): DiscoverDirectorySource {
  const [id, name, kind, portalUrl, einRaw, geosRaw, focusSummary, unsol, roll, req501] =
    row.split('|');
  const ein = einRaw || null;
  const digits = ein ? ein.replace(/[^0-9]/g, '') : '';
  return {
    id,
    name,
    sourceType: kind as DiscoverSourceType,
    portalUrl,
    ein,
    propublicaUrl: digits
      ? `https://projects.propublica.org/nonprofits/organizations/${digits}`
      : id === 'propublica_990pf_index'
        ? portalUrl
        : null,
    geographies: geosRaw.split(',').filter(Boolean),
    focusSummary,
    requires501c3: req501 !== '0',
    acceptsUnsolicited: FLAG(unsol),
    rolling: FLAG(roll),
    deadlineIso: null,
    amountMinUsd: null,
    amountMaxUsd: null,
    matchPercent: null,
  };
}

export const CURATED_DISCOVER_DIRECTORY: readonly DiscoverDirectorySource[] = [
  'grants_gov|Grants.gov|federal|https://www.grants.gov/search-grants||US|Official US federal grant clearinghouse across 26 grantmaking agencies.|1|1|1',
  'ca_portal|California Grants Portal|state_portal|https://www.grants.ca.gov/grants/||CA|Official California state agency grant opportunities portal.|1|1|1',
  'ny_portal|New York State Grants Gateway|state_portal|https://grantsmanagement.ny.gov/||NY|Official New York State grant management and opportunity portal.|1|1|1',
  'tx_portal|Texas eGrants|state_portal|https://egrants.gov.texas.gov/||TX|State of Texas Office of the Governor grant portal.|1|1|1',
  'wa_portal|Washington State Grants|state_portal|https://ofm.wa.gov/budget/budget-related-information/grants||WA|Washington Office of Financial Management grant directory.|1|1|1',
  'fl_portal|Florida Grants|state_portal|https://www.myfloridacfo.com/division/aa/grants||FL|Florida Chief Financial Officer state grant listings.|1|1|1',
  'nv_portal|Nevada Office of Federal Assistance|state_portal|https://www.ofa.nv.gov/grant-discovery/||NV|Nevada state grant discovery clearinghouse.|1|1|1',
  'irvine_990pf|The James Irvine Foundation|foundation_990pf|https://www.irvine.org/grants/|94-1236937|CA|IRS 990-PF California workforce, civic engagement, and community grants.|?|?|1',
  'hewlett_990pf|The William and Flora Hewlett Foundation|foundation_990pf|https://hewlett.org/grants/|94-1655673|US,CA|IRS 990-PF education, environment, arts, and effective philanthropy.|?|?|1',
  'calwellness_990pf|The California Wellness Foundation|foundation_990pf|https://www.calwellness.org/apply-for-a-grant/|95-4292101|CA|IRS 990-PF health equity, violence prevention, and community wellness.|1|1|1',
  'weingart_990pf|Weingart Foundation|foundation_990pf|https://weingartfnd.org/apply-for-a-grant/|95-6054814|CA|IRS 990-PF unrestricted operating support across Southern California.|1|1|1',
  'packard_990pf|The David and Lucile Packard Foundation|foundation_990pf|https://www.packard.org/grants-and-investments/|94-2278431|US,CA|IRS 990-PF children, families, conservation, science, and local grants.|?|?|1',
  'ford_990pf|Ford Foundation|foundation_990pf|https://www.fordfoundation.org/work/our-grants/|13-1684331|US|IRS 990-PF social justice, civic engagement, and economic fairness.|?|?|1',
  'propublica_990pf_index|ProPublica Nonprofit Explorer (990-PF)|foundation_990pf|https://projects.propublica.org/nonprofits/||US|Search IRS Form 990-PF Part XV grant histories across US private foundations.|1|1|0',
].map(parseSourceRow);

export interface OrgMatchContext {
  has501c3?: boolean | null;
  orgState?: string | null;
  annualBudgetUsd?: number | null;
  availableMatchUsd?: number | null;
}
export type MatchVerdict = 'eligible' | 'blocked' | 'needs_review';
export type DimensionState = 'pass' | 'tight' | 'unknown' | 'blocked';
export const VERDICT_LABELS: Record<MatchVerdict, string> = {
  eligible: 'Eligible',
  needs_review: 'Needs review',
  blocked: 'Blocked',
};

export interface OpportunityMatchEvaluation {
  verdict: MatchVerdict;
  deadline: { state: DimensionState; label: string; daysUntil: number | null };
  amount: { state: DimensionState; label: string };
  eligibility: { state: DimensionState; label: string };
  disqualifiers: string[];
  reviewNotes: string[];
}

const NATIONWIDE = new Set(['us', 'usa', 'national', 'nationwide', 'united states', 'all us']);
const normalizeGeo = (raw: string) =>
  STATE_CODES[raw.trim().toLowerCase()] ?? raw.trim().toUpperCase();

function parseIsoDayUtc(value: string | null | undefined): number | null {
  const m = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim()) : null;
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
    ? Math.floor(dt.getTime() / 86_400_000)
    : null;
}

function evalDeadline(
  opp: GrantOpportunityMatchInput,
  todayIso: string,
  disq: string[],
  notes: string[],
): OpportunityMatchEvaluation['deadline'] {
  const [dDay, tDay] = [parseIsoDayUtc(opp.deadlineIso), parseIsoDayUtc(todayIso)];
  if (dDay !== null && tDay !== null) {
    const days = dDay - tDay;
    if (days < 0) {
      disq.push('Submission deadline has passed');
      return { state: 'blocked', label: 'Deadline passed', daysUntil: days };
    }
    if (days < 14) {
      notes.push(`Only ${days} days left before deadline`);
      return { state: 'tight', label: `${days}d lead time (tight)`, daysUntil: days };
    }
    return { state: 'pass', label: `${days}d lead time`, daysUntil: days };
  }
  if (opp.rolling === true)
    return { state: 'pass', label: 'Rolling / live index', daysUntil: null };
  notes.push('Confirm current submission cycle');
  return { state: 'unknown', label: 'Cycle check needed', daysUntil: null };
}

function evalAmount(
  opp: GrantOpportunityMatchInput,
  org: OrgMatchContext,
  disq: string[],
  notes: string[],
): OpportunityMatchEvaluation['amount'] {
  const budget =
    typeof org.annualBudgetUsd === 'number' && org.annualBudgetUsd > 0 ? org.annualBudgetUsd : null;
  const [minUsd, maxUsd] = [
    typeof opp.amountMinUsd === 'number' ? opp.amountMinUsd : null,
    typeof opp.amountMaxUsd === 'number' ? opp.amountMaxUsd : null,
  ];
  if (budget !== null && minUsd !== null && minUsd > budget * 2) {
    disq.push('Minimum award exceeds 2x organization annual budget');
    return { state: 'blocked', label: 'Exceeds 2x budget' };
  }
  if (budget !== null && maxUsd !== null && maxUsd > budget * 2) {
    notes.push('Upper award range exceeds 2x budget; scope ask conservatively');
    return { state: 'tight', label: 'Upper range > 2x budget' };
  }
  if (budget !== null && (minUsd !== null || maxUsd !== null))
    return { state: 'pass', label: 'Fits org budget' };
  if (budget === null && (minUsd !== null || maxUsd !== null)) {
    notes.push('Add annual budget to verify award size fit');
    return { state: 'unknown', label: 'Add budget to score' };
  }
  return { state: 'unknown', label: 'Varies by RFP' };
}

function evalEligibility(
  opp: GrantOpportunityMatchInput,
  org: OrgMatchContext,
  disq: string[],
  notes: string[],
): OpportunityMatchEvaluation['eligibility'] {
  const [b0, n0] = [disq.length, notes.length];
  if (opp.acceptsUnsolicited === false) disq.push('Invitation only; no unsolicited applications');
  else if (opp.acceptsUnsolicited === null)
    notes.push('Confirm whether funder accepts open applications');
  if (opp.requires501c3 === true && org.has501c3 === false)
    disq.push('Requires active 501(c)(3) tax-exempt status');
  else if (opp.requires501c3 === true && org.has501c3 == null)
    notes.push('Confirm 501(c)(3) status');
  const geos = opp.geographies ?? [];
  if (geos.length > 0 && !geos.some((g) => NATIONWIDE.has(g.trim().toLowerCase()))) {
    const st = org.orgState?.trim() ?? '';
    if (!st) notes.push(`Limited to ${geos.join(', ')}; set organization state`);
    else if (!geos.some((g) => normalizeGeo(g) === normalizeGeo(st)))
      disq.push(`Geographic scope limited to ${geos.join(', ')}`);
  }
  const pct = typeof opp.matchPercent === 'number' ? opp.matchPercent : null;
  if (pct !== null && pct > 0) {
    const basis = opp.amountMinUsd ?? opp.amountMaxUsd ?? null;
    const req = basis !== null && basis > 0 ? Math.round((basis * pct) / 100) : null;
    if (typeof org.availableMatchUsd === 'number') {
      if (
        (req !== null && req > org.availableMatchUsd) ||
        (req === null && org.availableMatchUsd <= 0)
      )
        disq.push(`Requires ${pct}% cash match exceeding available match`);
    } else if (pct > 50) disq.push(`Cash match (${pct}%) exceeds 50% limit`);
    else notes.push(`Confirm ${pct}% cash match availability`);
  }
  return disq.length > b0
    ? { state: 'blocked', label: 'Ineligible' }
    : notes.length > n0
      ? { state: 'tight', label: 'Verify eligibility' }
      : { state: 'pass', label: 'Eligible' };
}

export function evaluateGrantOpportunityMatch(
  opportunity: GrantOpportunityMatchInput,
  org: OrgMatchContext,
  todayIso: string = orgLocalDate(),
): OpportunityMatchEvaluation {
  const [disqualifiers, reviewNotes]: [string[], string[]] = [[], []];
  const deadline = evalDeadline(opportunity, todayIso, disqualifiers, reviewNotes);
  const amount = evalAmount(opportunity, org, disqualifiers, reviewNotes);
  const eligibility = evalEligibility(opportunity, org, disqualifiers, reviewNotes);
  const verdict: MatchVerdict =
    disqualifiers.length > 0
      ? 'blocked'
      : deadline.state !== 'pass' ||
          amount.state === 'tight' ||
          eligibility.state !== 'pass' ||
          reviewNotes.length > 0
        ? 'needs_review'
        : 'eligible';
  return { verdict, deadline, amount, eligibility, disqualifiers, reviewNotes };
}

export function filterDiscoverSources(
  sources: readonly DiscoverDirectorySource[],
  filters: { query: string; sourceType: DiscoverSourceFilter },
): DiscoverDirectorySource[] {
  const q = filters.query.trim().toLowerCase();
  return sources.filter(
    (s) =>
      (filters.sourceType === 'all' || s.sourceType === filters.sourceType) &&
      (!q ||
        `${s.name} ${s.ein ?? ''} ${s.focusSummary} ${s.geographies.join(' ')}`
          .toLowerCase()
          .includes(q)),
  );
}

export function parseOptionalUsd(raw: string): number | null {
  const n = Number(raw.replace(/[^0-9.]/g, '') || Number.NaN);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const formatDiscoverSourceMeta = (s: DiscoverDirectorySource): string =>
  [DISCOVER_SOURCE_LABELS[s.sourceType], s.ein ? `EIN ${s.ein}` : '', s.geographies.join(', ')]
    .filter(Boolean)
    .join(' · ');

export const getMatchDimensionChips = (m: OpportunityMatchEvaluation) =>
  [
    ['Deadline', m.deadline.state, m.deadline.label],
    ['Amount', m.amount.state, m.amount.label],
    ['Eligibility', m.eligibility.state, m.eligibility.label],
  ] as const;

export const getMatchFeedbackLine = (
  m: OpportunityMatchEvaluation,
): { text: string; urgent: boolean } | null =>
  m.disqualifiers.length > 0
    ? { text: `Disqualifier: ${m.disqualifiers.join('; ')}`, urgent: true }
    : m.reviewNotes[0]
      ? { text: `Check: ${m.reviewNotes[0]}`, urgent: false }
      : null;

export const getDiscoverSourceLinks = (s: DiscoverDirectorySource) => [
  { href: s.portalUrl, label: 'Open portal', primary: true },
  ...(s.propublicaUrl && s.propublicaUrl !== s.portalUrl
    ? [{ href: s.propublicaUrl, label: '990-PF filing', primary: false }]
    : []),
];
