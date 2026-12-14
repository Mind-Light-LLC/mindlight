/**
 * One honest sentence about a `connector_import` job, read from its row.
 *
 * This is how Phil states import status: from system state, never from free
 * text. Pure, no `any`, no em dashes.
 */

export interface ImportJobState {
  status: string;
  attempts: number;
  result: Record<string, unknown> | null;
  error: string | null;
  run_after: string | null;
}

export const CONNECTOR_NAMES: Readonly<Record<string, string>> = {
  kindful: 'Kindful',
  salesforce: 'Salesforce',
  monday: 'Monday.com',
  quickbooks: 'QuickBooks',
  plaid: 'Plaid',
  stripe: 'Stripe',
  bloomerang: 'Bloomerang',
  littlegreenlight: 'Little Green Light',
  lgl: 'Little Green Light',
  donorperfect: 'DonorPerfect',
  neoncrm: 'Neon CRM',
  neon: 'Neon CRM',
  blackbaud: "Blackbaud Raiser's Edge NXT",
  financialedge: 'Blackbaud Financial Edge NXT',
  financial_edge: 'Blackbaud Financial Edge NXT',
  fenxt: 'Blackbaud Financial Edge NXT',
  hubspot: 'HubSpot',
  mailchimp: 'Mailchimp',
  givebutter: 'Givebutter',
  'givebutter-crm': 'Givebutter CRM',
  givebutter_crm: 'Givebutter CRM',
  zeffy: 'Zeffy',
  submittable: 'Submittable',
  donorbox: 'Donorbox',
  ramp: 'Ramp',
  brex: 'Brex',
  eventbrite: 'Eventbrite',
  mailerlite: 'MailerLite',
  airtable: 'Airtable',
  jotform: 'Jotform',
};

export function connectorDisplayName(provider: string): string {
  const known = CONNECTOR_NAMES[provider] ?? CONNECTOR_NAMES[provider.toLowerCase()];
  if (known) return known;
  const trimmed = provider.trim();
  if (!trimmed) return 'connector';
  return trimmed
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const REASON_MAX = 120;
/** Built from its code point so this file never carries the character itself. */
const EM_DASH = String.fromCharCode(0x2014);

function rec(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** "412 donors, 1,903 gifts" (plus optional grants/campaigns/accounts/transactions when non-zero). */
export function countsPhrase(counts: unknown): string {
  const c = rec(counts);
  const donors = count(c.donors);
  const gifts = count(c.gifts);
  const grants = count(c.grants);
  const campaigns = count(c.campaigns);
  const accounts = count(c.accounts);
  const transactions = count(c.transactions);
  if (donors === 0 && gifts === 0 && (accounts > 0 || transactions > 0)) {
    const finParts: string[] = [];
    if (accounts > 0) finParts.push(plural(accounts, 'account', 'accounts'));
    if (transactions > 0) finParts.push(plural(transactions, 'transaction', 'transactions'));
    return finParts.join(', ');
  }
  const parts = [plural(donors, 'donor', 'donors'), plural(gifts, 'gift', 'gifts')];
  if (grants > 0) parts.push(plural(grants, 'grant', 'grants'));
  if (campaigns > 0) parts.push(plural(campaigns, 'campaign', 'campaigns'));
  if (accounts > 0) parts.push(plural(accounts, 'account', 'accounts'));
  if (transactions > 0) parts.push(plural(transactions, 'transaction', 'transactions'));
  return parts.join(', ');
}

/** A failure reason short enough to say aloud, on one line, with no trailing stop. */
export function shortReason(error: string | null): string {
  const flat = (error ?? '')
    .split(EM_DASH)
    .join(', ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '');
  if (!flat) return 'an unknown error';
  return flat.length <= REASON_MAX ? flat : `${flat.slice(0, REASON_MAX - 3).trimEnd()}...`;
}

export function importStatusSentence(job: ImportJobState): string {
  const result = rec(job.result);
  const slug = String(result.connector ?? 'kindful');
  const name = CONNECTOR_NAMES[slug] ?? connectorDisplayName(slug);
  const subject = `Your ${name} import`;
  switch (job.status) {
    case 'pending':
      if (job.error && job.attempts > 0) {
        return `${subject} did not finish: ${shortReason(job.error)}; I will retry.`;
      }
      return `${subject} is queued.`;
    case 'processing':
      return `${subject} is running.`;
    case 'completed':
      if (result.continued === true) {
        return `${subject} is running: ${countsPhrase(result.counts)} so far.`;
      }
      return `${subject} finished: ${countsPhrase(result.counts)}.`;
    case 'failed':
      return `${subject} did not finish: ${shortReason(job.error)}.`;
    case 'cancelled':
      return `${subject} was cancelled.`;
    default:
      return `${subject} is in an unknown state.`;
  }
}
