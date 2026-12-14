/**
 * Vendor preset definitions, header auto-detection, and cell cleaners for
 * Keela, Paybee (gala paddle-raise, auction, and ticket exports), and
 * corporate matching-gift portals (Benevity, CyberGrants, Double the Donation).
 *
 * Pure. No `any`. No em dashes.
 */

import type { DonorImportMapping } from './types';
import { proposeMapping } from './mappingEngine';

export {
  prepareMultiSourceDataset,
  type MultiSourceSummaryCounts,
  type StagedCsvSourceFile,
} from './multiSourceDeduplicator';

export type DonorCsvPresetId = 'keela' | 'paybee' | 'matching_gift' | 'generic';

export interface DonorCsvPresetMeta {
  id: DonorCsvPresetId;
  label: string;
  badge: string;
  description: string;
  signatureHeaders: readonly string[];
  headerAliases: Readonly<Partial<Record<keyof DonorImportMapping, readonly string[]>>>;
}

const normHeader = (h: string): string =>
  h.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

export const DONOR_CSV_PRESETS: Readonly<Record<DonorCsvPresetId, DonorCsvPresetMeta>> = {
  keela: {
    id: 'keela',
    label: 'Keela CRM',
    badge: 'Keela Export',
    description:
      'Maps Origin ID, Gift Date/Amount, and Impact Area into canonical donor and gift fields.',
    signatureHeaders: [
      'origin id',
      'total amount of gift',
      'date of gift',
      'impact area',
      'name first name',
    ],
    headerAliases: {
      constituent_id: ['origin id', 'keela contact id', 'contact id'],
      source_gift_id: ['transaction id', 'gift id', 'receipt number'],
      first_name: ['name first name', 'first name'],
      last_name: ['name last name', 'last name'],
      donor_name: ['full name', 'contact name', 'donor name'],
      donor_email: ['primary email', 'email', 'email address'],
      email_work: ['work email'],
      phone: ['primary phone', 'phone', 'mobile phone'],
      address_line1: ['street', 'address line 1', 'primary street'],
      address_city: ['city', 'primary city'],
      address_state: ['state', 'province', 'primary state'],
      address_zip: ['postal code', 'primary postal code', 'zip', 'zip code'],
      amount: ['total amount of gift', 'gift amount', 'amount'],
      created_at: ['date of gift', 'gift date', 'transaction date'],
      fund: ['impact area', 'fund', 'designation'],
      campaign: ['campaign'],
      appeal: ['source', 'appeal'],
      payment_method: ['payment method'],
      gift_type: ['gift type'],
    },
  },
  paybee: {
    id: 'paybee',
    label: 'Paybee Gala & Auction',
    badge: 'Paybee Gala',
    description:
      'Maps paddle-raise, winning auction bids, event tickets, and tax-deductible portions.',
    signatureHeaders: [
      'paddle number',
      'paybee transaction id',
      'winning bid',
      'paddle raise amount',
      'bidder id',
      'auction item',
    ],
    headerAliases: {
      constituent_id: ['bidder id', 'paddle number', 'guest id'],
      source_gift_id: ['paybee transaction id', 'order id', 'transaction id', 'pledge id'],
      donor_name: ['bidder name', 'guest name', 'donor name', 'full name', 'name'],
      first_name: ['bidder first name', 'first name'],
      last_name: ['bidder last name', 'last name'],
      donor_email: ['bidder email', 'guest email', 'email', 'donor email'],
      phone: ['bidder phone', 'guest phone', 'phone', 'mobile'],
      address_zip: ['billing zip', 'zip code', 'zip', 'postal code'],
      amount: [
        'gross amount',
        'winning bid',
        'paddle raise amount',
        'donation amount',
        'total amount',
        'amount',
      ],
      deductible_amount: ['tax deductible amount', 'deductible amount', 'eligible amount'],
      created_at: ['transaction date', 'event date', 'payment date', 'date'],
      campaign: ['event name', 'gala name', 'campaign'],
      fund: ['fund', 'program', 'auction item', 'item name', 'designation'],
      gift_type: ['contribution type', 'item type', 'type'],
      payment_method: ['payment method', 'tender'],
    },
  },
  matching_gift: {
    id: 'matching_gift',
    label: 'Employer Matching Gifts',
    badge: 'Corporate Match',
    description:
      'Maps Benevity, CyberGrants, and Double the Donation corporate match disbursements.',
    signatureHeaders: [
      'employer name',
      'matching company',
      'match status',
      'match reference id',
      'benevity transaction id',
      'cybergrants match id',
      'company match amount',
    ],
    headerAliases: {
      constituent_id: ['employee id', 'donor id', 'constituent id'],
      source_gift_id: [
        'match reference id',
        'corporate match id',
        'benevity transaction id',
        'cybergrants match id',
        'transaction reference',
        'transaction id',
      ],
      donor_name: ['donor name', 'employee name', 'supporter name', 'full name'],
      first_name: ['employee first name', 'donor first name', 'first name'],
      last_name: ['employee last name', 'donor last name', 'last name'],
      donor_email: ['employee email', 'donor email', 'email'],
      email_work: ['work email'],
      org_name: ['employer name', 'matching company', 'company name', 'employer'],
      phone: ['employee phone', 'phone'],
      address_zip: ['postal code', 'zip code', 'zip'],
      amount: [
        'company match amount',
        'match amount',
        'total disbursed',
        'donation amount',
        'amount',
      ],
      created_at: ['disbursement date', 'match date', 'donation date', 'gift date', 'date'],
      fund: ['program designation', 'cause name', 'project name', 'designation', 'fund'],
      campaign: ['campaign', 'giving campaign'],
      message: ['match status', 'disbursement status', 'notes'],
    },
  },
  generic: {
    id: 'generic',
    label: 'Standard CSV',
    badge: 'Standard CSV',
    description: 'Auto-maps standard donor, gift date, amount, and designation columns.',
    signatureHeaders: [],
    headerAliases: {},
  },
};

export function detectDonorCsvPreset(headers: readonly string[]): DonorCsvPresetId {
  const normalized = headers.map(normHeader);
  let [best, bestScore]: [DonorCsvPresetId, number] = ['generic', 0];
  for (const id of ['matching_gift', 'paybee', 'keela'] as const) {
    const hits = DONOR_CSV_PRESETS[id].signatureHeaders.filter((sig) =>
      normalized.some((h) => h === sig || h.includes(sig)),
    ).length;
    if (hits > bestScore) [best, bestScore] = [id, hits];
  }
  return bestScore > 0 ? best : 'generic';
}

export function applyPresetMapping(
  headers: readonly string[],
  rows: readonly Record<string, unknown>[],
  presetId: DonorCsvPresetId,
): DonorImportMapping {
  const base = { ...proposeMapping(headers, rows).mapping };
  if (presetId === 'generic') return base;
  const preset = DONOR_CSV_PRESETS[presetId];
  const pairs = headers.map((h) => ({ raw: h, norm: normHeader(h) }));
  const taken = new Set(Object.values(base).filter((v): v is string => Boolean(v)));

  for (const [fieldKey, aliases] of Object.entries(preset.headerAliases)) {
    const key = fieldKey as keyof DonorImportMapping;
    if (!aliases?.length) continue;
    const match = aliases
      .map((a) => pairs.find((p) => p.norm === a || p.norm.includes(a)))
      .find((p) => p !== undefined);
    if (match && (!base[key] || !taken.has(match.raw))) {
      base[key] = match.raw;
      taken.add(match.raw);
    }
  }
  return base;
}

const MONTHS: Readonly<Record<string, string>> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

export function cleanCurrencyCell(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || s.startsWith('-');
  const numText = s.replace(/[(),$€£¥\s]|usd|cad/gi, '');
  if (!numText || !/^-?\d+(\.\d+)?$/.test(numText)) return null;
  const n = Math.abs(Number(numText));
  return Number.isFinite(n) ? Math.round((neg ? -n : n) * 100) / 100 : null;
}

export function cleanDateCell(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const sl = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(s);
  if (sl) {
    const [a, b, yr] = [Number(sl[1]), Number(sl[2]), sl[3].length === 2 ? `20${sl[3]}` : sl[3]];
    const [m, d] = a > 12 && b <= 12 ? [b, a] : [a, b];
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31)
      return `${yr}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const named = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  const m = named ? MONTHS[named[1].slice(0, 3).toLowerCase()] : undefined;
  return named && m ? `${named[3]}-${m}-${named[2].padStart(2, '0')}` : null;
}
