import { formatEin, type FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import { formatNonUsCountry } from '@lib/nonprofitGlobalSearch';

/**
 * philOrgAnswer composes what the hero Phil card says about the organization
 * the visitor searched for. Every clause comes from a field actually present
 * on the search row; a missing field drops its clause rather than being
 * guessed, and nothing here invents a number.
 */

function clean(value: string | null | undefined): string {
  return (value ?? '').trim();
}

/** `$1.2M` style, with "about" whenever the rounding hid digits. */
export function formatRevenue(amount: number): string {
  const exact = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
  if (amount < 1000) return exact;
  const compact = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount);
  return `about ${compact}`;
}

function isUsEin(org: FederatedNonprofit, ein: string): boolean {
  if (org.source === 'propublica' || org.source === 'irs') return true;
  if (org.source === 'manual') return false;
  return clean(org.country).toUpperCase() === 'US' && /^\d{2}-?\d{7}$/.test(ein);
}

/** Where Phil says it looked, named for the register the row came from. */
export function readingLabel(org: FederatedNonprofit): string {
  if (org.source === 'propublica') return 'reading ProPublica filings';
  if (org.source === 'irs') return 'reading the IRS register';
  if (org.source === 'mindlight') return 'reading the Mindlight directory';
  if (org.source === 'wikidata' || org.source === 'ror') return 'reading global public records';
  return 'reading public records';
}

function buildPlace(org: FederatedNonprofit): string {
  const cityState = [clean(org.city), clean(org.state)].filter(Boolean).join(', ');
  const country = formatNonUsCountry(org.country);
  if (!country) return cityState;
  if (!cityState) return country;
  if (cityState.toLowerCase().includes(country.toLowerCase())) return cityState;
  return `${cityState}, ${country}`;
}

export function composeOrgAnswer(org: FederatedNonprofit): string {
  const name = clean(org.name) || 'This organization';
  const place = buildPlace(org);
  const category = clean(org.category);
  const ntee = clean(org.ntee_code);
  const listing =
    category && ntee ? `${category} (NTEE ${ntee})` : category || (ntee ? `NTEE ${ntee}` : '');

  const sentences: string[] = [];

  if (place && listing) sentences.push(`${name} is based in ${place} and listed under ${listing}.`);
  else if (place) sentences.push(`${name} is based in ${place}.`);
  else if (listing) sentences.push(`${name} is listed under ${listing}.`);
  else sentences.push(`I found ${name} in the public record.`);

  const ein = clean(org.ein);
  if (ein) {
    sentences.push(
      isUsEin(org, ein) ? `Its EIN is ${formatEin(ein)}.` : `Its registration number is ${ein}.`,
    );
  }

  const revenue = org.total_revenue;
  if (typeof revenue === 'number' && Number.isFinite(revenue) && revenue > 0) {
    sentences.push(`Its public filings show ${formatRevenue(revenue)} in total revenue.`);
  }

  sentences.push(
    org.source === 'mindlight' && org.owner_id
      ? 'It already has a Mindlight workspace. Want me to ask its team to let you in?'
      : 'Want me to set up your workspace from this?',
  );

  return sentences.join(' ');
}
