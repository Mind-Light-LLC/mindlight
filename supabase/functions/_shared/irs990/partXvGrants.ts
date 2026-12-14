/**
 * partXvGrants.ts — pure parser for a PRIVATE FOUNDATION's IRS Form 990-PF.
 *
 * A 990-PF is a public, free IRS filing that lists every grant the foundation
 * PAID during the year (recipient, address, purpose, amount) in its Part XV
 * supplementary information, plus the foundation's own identity and Part I
 * financial totals. That makes it the raw material for foundation prospecting:
 * "which foundations have historically funded orgs like you" without crawling a
 * single foundation website.
 *
 * Input is an e-filed 990-PF XML string. IRS e-file XML uses the default
 * namespace `http://www.irs.gov/efile`, so real filings carry NO element prefix,
 * but this parser tolerates a prefix defensively and accepts a small set of
 * legacy tag synonyms per field. Two grant containers exist and only ONE is a
 * real historical grant:
 *   - <GrantOrContributionPdDurYrGrp>     grants PAID during the year  (parsed)
 *   - <GrantOrContributionApprovedFutrGrp> approved for the FUTURE     (skipped)
 *
 * Only paid-during-year grants are returned so `foundation_grants_history` holds
 * money that actually moved. Amounts read the grant-scoped <Amt> leaf inside a
 * grant block only, never a stray <Amt> elsewhere in the return.
 *
 * Dependency-free: no XML library, no DOM, no network, no DB. Any input that is
 * empty, malformed, or not a 990-PF yields empty results rather than throwing.
 *
 * No `any`. Strict Deno. No em dashes.
 */

import { cleanText, extractBlocks, firstBlock, firstLeafNumber, firstLeafText } from './xmlScan.ts';

export interface Form990PfGrant {
  /** Recipient org name (business first, person fallback) exactly as filed. */
  recipientName: string;
  /** Recipient street address, when reported. */
  recipientAddress?: string;
  /** Recipient city, when reported. */
  recipientCity?: string;
  /** Recipient two-letter US state code, when reported. */
  recipientState?: string;
  /** Recipient ZIP, when reported. */
  recipientZip?: string;
  /** Grant / contribution purpose as stated on the filing. */
  purpose?: string;
  /** Grant amount in whole USD. */
  amount: number;
}

export interface Form990PfSummary {
  /** Nine-digit EIN with no punctuation, or '' when unreadable. */
  ein: string;
  /** Foundation legal name exactly as filed. */
  name: string;
  address?: string;
  city?: string;
  /** Two-letter US state code of the foundation, when reported. */
  state?: string;
  zip?: string;
  /** Filing tax year (four digit) or null when not derivable. */
  taxYear: number | null;
  /** Fair-market value of assets at end of year (Part II), when reported. */
  totalAssets?: number;
  /** Net investment income (Part I), when reported. */
  investmentIncome?: number;
  /** Tax-period end date (ISO yyyy-mm-dd) used for `last_990_filed`. */
  taxPeriodEnd?: string;
}

export interface FoundationAggregates {
  grantCount: number;
  totalGiving: number;
  avgGrantAmount: number | null;
  medianGrantAmount: number | null;
  minGrantAmount: number | null;
  maxGrantAmount: number | null;
  /** Two-letter state codes the foundation funds most, most-funded first. */
  geographicFocus: string[];
  /** Coarse topic labels derived from grant-purpose keywords. */
  topicAreas: string[];
  /** Human band for the typical grant, e.g. "$10K-$100K". */
  granteeBudgetRange: string | null;
}

/** The paid-during-year grant container (modern first, legacy synonyms after). */
const GRANT_PAID_TAGS = [
  'GrantOrContributionPdDurYrGrp',
  'GrantOrContriPaidDuringYearGrp',
  'GrantsPaidDuringYear',
] as const;

const RECIPIENT_BUSINESS_TAGS = ['BusinessNameLine1Txt', 'BusinessNameLine1'] as const;
const RECIPIENT_PERSON_TAGS = ['RecipientPersonNm', 'RecipientPersonName'] as const;
const RECIPIENT_ADDRESS_TAGS = ['AddressLine1Txt', 'AddressLine1'] as const;
const RECIPIENT_CITY_TAGS = ['CityNm', 'City'] as const;
const RECIPIENT_STATE_TAGS = ['StateAbbreviationCd', 'State'] as const;
const RECIPIENT_ZIP_TAGS = ['ZIPCd', 'ZIPCode'] as const;
const PURPOSE_TAGS = [
  'GrantOrContributionPurposeTxt',
  'PurposeOfGrantOrContributionTxt',
  'GrantOrContributionPurpose',
] as const;
const AMOUNT_TAGS = ['Amt', 'Amount'] as const;

/** Container that wraps a recipient address block inside a grant group. */
const RECIPIENT_US_ADDRESS_TAGS = ['RecipientUSAddress', 'USAddress'] as const;

const EIN_TAGS = ['EIN'] as const;
const FILER_NAME_TAGS = ['BusinessNameLine1Txt', 'BusinessNameLine1'] as const;
const TAX_YEAR_TAGS = ['TaxYr', 'TaxYear'] as const;
const TAX_PERIOD_END_TAGS = ['TaxPeriodEndDt', 'TaxPeriodEndDate'] as const;
const FMV_ASSETS_TAGS = ['FMVAssetsEOYAmt', 'TotalAssetsEOYAmt', 'TotalAssetsEOY'] as const;
const NET_INVESTMENT_INCOME_TAGS = [
  'NetInvestmentIncomeAmt',
  'InvestmentIncomeAmt',
  'NetInvestmentIncome',
] as const;

/** Read the address sub-block of a grant group (US address container only). */
function readRecipientAddress(block: string): {
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
} {
  let container = '';
  for (const tag of RECIPIENT_US_ADDRESS_TAGS) {
    container = firstBlock(block, tag);
    if (container) break;
  }
  // Fall back to the grant block itself when the address is not wrapped.
  const scope = container || block;
  const out: { address?: string; city?: string; state?: string; zip?: string } = {};
  const address = firstLeafText(scope, RECIPIENT_ADDRESS_TAGS);
  if (address) out.address = address;
  const city = firstLeafText(scope, RECIPIENT_CITY_TAGS);
  if (city) out.city = city;
  const stateRaw = firstLeafText(scope, RECIPIENT_STATE_TAGS);
  const state = stateRaw.replace(/[^A-Za-z]/g, '').toUpperCase();
  if (state.length === 2) out.state = state;
  const zip = firstLeafText(scope, RECIPIENT_ZIP_TAGS);
  if (zip) out.zip = zip;
  return out;
}

/** Read the recipient name: business-name line first, then a person name. */
function readRecipientName(block: string): string {
  const business = firstLeafText(block, RECIPIENT_BUSINESS_TAGS);
  if (business) return business;
  return firstLeafText(block, RECIPIENT_PERSON_TAGS);
}

/**
 * Parse the grants a foundation PAID during the year from a 990-PF XML string.
 * Blank-name or non-positive-amount rows are skipped. Returns [] on any input
 * that is empty, malformed, or missing the paid-during-year grant schedule.
 */
export function parseFoundationGrants(xml: string): Form990PfGrant[] {
  if (typeof xml !== 'string' || xml.length === 0) return [];

  const grants: Form990PfGrant[] = [];
  const blocks: string[] = [];
  for (const tag of GRANT_PAID_TAGS) {
    for (const b of extractBlocks(xml, tag)) blocks.push(b);
  }

  for (const block of blocks) {
    const recipientName = readRecipientName(block);
    if (!recipientName) continue;

    const amount = firstLeafNumber(block, AMOUNT_TAGS);
    if (amount === undefined || !Number.isFinite(amount) || amount <= 0) continue;

    const grant: Form990PfGrant = {
      recipientName,
      amount: Math.round(amount),
    };
    const purpose = firstLeafText(block, PURPOSE_TAGS);
    if (purpose) grant.purpose = purpose;
    const addr = readRecipientAddress(block);
    if (addr.address) grant.recipientAddress = addr.address;
    if (addr.city) grant.recipientCity = addr.city;
    if (addr.state) grant.recipientState = addr.state;
    if (addr.zip) grant.recipientZip = addr.zip;

    grants.push(grant);
  }

  return grants;
}

/** Extract a four-digit tax year from an explicit tag or the period-end date. */
export function extractTaxYear(xml: string): number | null {
  if (typeof xml !== 'string' || !xml) return null;
  const explicit = Number(firstLeafText(xml, TAX_YEAR_TAGS));
  if (Number.isInteger(explicit) && explicit >= 1900 && explicit <= 2200) return explicit;
  const periodEnd = firstLeafText(xml, TAX_PERIOD_END_TAGS);
  const m = periodEnd.match(/^(\d{4})-\d{2}-\d{2}/);
  if (m) {
    const year = Number(m[1]);
    if (Number.isInteger(year) && year >= 1900 && year <= 2200) return year;
  }
  return null;
}

/**
 * Parse the foundation's own identity and Part I financial totals from a 990-PF.
 * Returns null when no readable EIN is present (not a usable foundation record).
 * The filer identity is read from the ReturnHeader Filer block so a recipient
 * EIN inside a grant schedule can never be mistaken for the foundation's EIN.
 */
export function parseFoundationSummary(xml: string): Form990PfSummary | null {
  if (typeof xml !== 'string' || !xml) return null;

  const header = firstBlock(xml, 'ReturnHeader') || xml;
  const filer = firstBlock(header, 'Filer') || header;

  const einRaw = firstLeafText(filer, EIN_TAGS);
  const ein = einRaw.replace(/\D/g, '');
  if (ein.length !== 9) return null;

  const name = firstLeafText(filer, FILER_NAME_TAGS);

  const summary: Form990PfSummary = {
    ein,
    name,
    taxYear: extractTaxYear(xml),
  };

  const addressBlock = firstBlock(filer, 'USAddress') || filer;
  const address = firstLeafText(addressBlock, RECIPIENT_ADDRESS_TAGS);
  if (address) summary.address = address;
  const city = firstLeafText(addressBlock, RECIPIENT_CITY_TAGS);
  if (city) summary.city = city;
  const stateRaw = firstLeafText(addressBlock, RECIPIENT_STATE_TAGS).replace(/[^A-Za-z]/g, '');
  if (stateRaw.length === 2) summary.state = stateRaw.toUpperCase();
  const zip = firstLeafText(addressBlock, RECIPIENT_ZIP_TAGS);
  if (zip) summary.zip = zip;

  const assets = firstLeafNumber(xml, FMV_ASSETS_TAGS);
  if (assets !== undefined) summary.totalAssets = Math.round(assets);
  const invIncome = firstLeafNumber(xml, NET_INVESTMENT_INCOME_TAGS);
  if (invIncome !== undefined) summary.investmentIncome = Math.round(invIncome);

  const periodEnd = firstLeafText(xml, TAX_PERIOD_END_TAGS);
  const m = periodEnd.match(/^\d{4}-\d{2}-\d{2}/);
  if (m) summary.taxPeriodEnd = m[0];

  return summary;
}

/** Coarse purpose-keyword to topic map. Order does not matter. */
const TOPIC_KEYWORDS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Education', ['education', 'school', 'literacy', 'scholarship', 'tutor', 'stem', 'college']],
  ['Youth Development', ['youth', 'children', 'kids', 'after school', 'afterschool', 'mentor']],
  ['Health', ['health', 'medical', 'hospital', 'clinic', 'disease', 'mental health', 'wellness']],
  ['Arts & Culture', ['art', 'arts', 'music', 'museum', 'theater', 'theatre', 'cultural', 'dance']],
  ['Environment', ['environment', 'conservation', 'climate', 'wildlife', 'sustainab', 'water']],
  ['Human Services', ['homeless', 'housing', 'food', 'hunger', 'shelter', 'poverty', 'refugee']],
  ['Community Development', ['community', 'neighborhood', 'economic development', 'workforce']],
  ['Animal Welfare', ['animal', 'wildlife', 'shelter', 'humane']],
  ['Research', ['research', 'science', 'fellowship']],
  ['Religion', ['church', 'ministry', 'faith', 'congregation', 'synagogue', 'mosque']],
];

function deriveTopicAreas(grants: Form990PfGrant[]): string[] {
  const counts = new Map<string, number>();
  for (const g of grants) {
    const text = (g.purpose ?? '').toLowerCase();
    if (!text) continue;
    for (const [topic, keywords] of TOPIC_KEYWORDS) {
      if (keywords.some((k) => text.includes(k))) {
        counts.set(topic, (counts.get(topic) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([topic]) => topic);
}

function deriveGeographicFocus(grants: Form990PfGrant[]): string[] {
  const counts = new Map<string, number>();
  for (const g of grants) {
    if (!g.recipientState) continue;
    counts.set(g.recipientState, (counts.get(g.recipientState) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([state]) => state);
}

function median(sortedAsc: number[]): number | null {
  if (sortedAsc.length === 0) return null;
  const mid = Math.floor(sortedAsc.length / 2);
  if (sortedAsc.length % 2 === 1) return sortedAsc[mid];
  return Math.round((sortedAsc[mid - 1] + sortedAsc[mid]) / 2);
}

function budgetBand(median: number | null): string | null {
  if (median === null) return null;
  if (median < 5_000) return 'Under $5K';
  if (median < 25_000) return '$5K-$25K';
  if (median < 100_000) return '$25K-$100K';
  if (median < 500_000) return '$100K-$500K';
  if (median < 1_000_000) return '$500K-$1M';
  return 'Over $1M';
}

/**
 * Derive foundation-level aggregates (grant statistics, geographic focus, topic
 * areas, typical grant band) from the parsed paid grants. Pure and total: an
 * empty grant list yields zeros and nulls, never a throw.
 */
export function deriveFoundationAggregates(grants: Form990PfGrant[]): FoundationAggregates {
  const amounts = grants.map((g) => g.amount).filter((n) => Number.isFinite(n));
  const grantCount = amounts.length;
  if (grantCount === 0) {
    return {
      grantCount: 0,
      totalGiving: 0,
      avgGrantAmount: null,
      medianGrantAmount: null,
      minGrantAmount: null,
      maxGrantAmount: null,
      geographicFocus: [],
      topicAreas: [],
      granteeBudgetRange: null,
    };
  }
  const totalGiving = amounts.reduce((sum, n) => sum + n, 0);
  const sorted = [...amounts].sort((a, b) => a - b);
  const med = median(sorted);
  return {
    grantCount,
    totalGiving,
    avgGrantAmount: Math.round(totalGiving / grantCount),
    medianGrantAmount: med,
    minGrantAmount: sorted[0],
    maxGrantAmount: sorted[sorted.length - 1],
    geographicFocus: deriveGeographicFocus(grants),
    topicAreas: deriveTopicAreas(grants),
    granteeBudgetRange: budgetBand(med),
  };
}
