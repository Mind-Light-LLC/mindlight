/**
 * Deterministic multi-source constituent & gift deduplicator across staged CSV
 * exports (Keela, Paybee, corporate matching-gift portals).
 *
 * Invariants:
 *   1. Never fabricates placeholder emails when email is blank (T262).
 *   2. Collapses duplicate transactions by external ID or constituent + date + amount + source.
 *   3. Joins constituents across files by normalized email, constituent ID, or
 *      normalized full name + postal/phone fallback when email is blank.
 *   4. Pure. No `any`. No em dashes.
 */

import type { DonorImportMapping } from './types';
import {
  applyPresetMapping,
  cleanCurrencyCell,
  cleanDateCell,
  type DonorCsvPresetId,
} from './multiSourcePresets';

export interface StagedCsvSourceFile {
  fileName: string;
  preset: DonorCsvPresetId;
  headers: string[];
  rows: Array<Record<string, unknown>>;
}

export interface MultiSourceSummaryCounts {
  rawRows: number;
  cleanedGifts: number;
  deduplicatedConstituents: number;
  duplicatesCollapsed: number;
  matchingGiftRows: number;
  detectedPresets: DonorCsvPresetId[];
}

export interface PreparedMultiSourceDataset {
  mergedHeaders: string[];
  cleanedRows: Array<Record<string, unknown>>;
  mapping: DonorImportMapping;
  summary: MultiSourceSummaryCounts;
}

const CANONICAL_MAPPING: DonorImportMapping = {
  donor_name: 'Donor Name',
  first_name: 'First Name',
  last_name: 'Last Name',
  donor_email: 'Email Address',
  email_work: 'Work Email',
  org_name: 'Organization Name',
  phone: 'Phone',
  constituent_id: 'Constituent ID',
  address_zip: 'Postal Code',
  amount: 'Gift Amount',
  deductible_amount: 'Tax Deductible Amount',
  created_at: 'Gift Date',
  source_gift_id: 'Gift ID',
  campaign: 'Campaign',
  fund: 'Fund',
  appeal: 'Appeal',
  gift_type: 'Gift Type',
  payment_method: 'Payment Method',
  message: 'Note',
};

const CANONICAL_HEADERS = Object.values(CANONICAL_MAPPING).filter((v): v is string => Boolean(v));

const normEmail = (v: unknown): string | null => {
  const s = String(v ?? '')
    .trim()
    .toLowerCase();
  return s && s.includes('@') && !s.endsWith('@mindlight.local') ? s : null;
};
const normPhone = (v: unknown): string | null => {
  const d = String(v ?? '').replace(/\D+/g, '');
  return d.length >= 7 ? d.slice(-10) : null;
};
const normZip = (v: unknown): string | null => {
  const z = String(v ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  return z.length >= 5 ? z.slice(0, 5) : null;
};
const normName = (v: string): string =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function prepareMultiSourceDataset(
  sources: readonly StagedCsvSourceFile[],
  overrideMapping?: DonorImportMapping,
): PreparedMultiSourceDataset {
  if (sources.length === 0) {
    return {
      mergedHeaders: [],
      cleanedRows: [],
      mapping: {},
      summary: {
        rawRows: 0,
        cleanedGifts: 0,
        deduplicatedConstituents: 0,
        duplicatesCollapsed: 0,
        matchingGiftRows: 0,
        detectedPresets: [],
      },
    };
  }

  if (sources.length === 1) {
    const src = sources[0];
    const baseMap = overrideMapping ?? applyPresetMapping(src.headers, src.rows, src.preset);
    return summarizeAndCollapseRows(src.headers, src.rows, baseMap, [src.preset], src.preset);
  }

  const detectedPresets: DonorCsvPresetId[] = [];
  const unifiedRows: Array<Record<string, unknown>> = [];

  for (const src of sources) {
    if (!detectedPresets.includes(src.preset)) detectedPresets.push(src.preset);
    const m = applyPresetMapping(src.headers, src.rows, src.preset);
    const get = (row: Record<string, unknown>, k: keyof DonorImportMapping): string =>
      m[k] ? String(row[m[k]!] ?? '').trim() : '';

    for (const row of src.rows) {
      if (Object.values(row).every((v) => String(v ?? '').trim() === '')) continue;
      const [rawCid, rawGiftId] = [get(row, 'constituent_id'), get(row, 'source_gift_id')];
      unifiedRows.push({
        'Donor Name': get(row, 'donor_name'),
        'First Name': get(row, 'first_name'),
        'Last Name': get(row, 'last_name'),
        'Email Address': get(row, 'donor_email'),
        'Work Email': get(row, 'email_work'),
        'Organization Name': get(row, 'org_name'),
        Phone: get(row, 'phone'),
        'Constituent ID': rawCid ? `${src.preset}:${rawCid}` : '',
        'Postal Code': get(row, 'address_zip'),
        'Gift Amount': get(row, 'amount'),
        'Tax Deductible Amount': get(row, 'deductible_amount'),
        'Gift Date': cleanDateCell(get(row, 'created_at')) ?? get(row, 'created_at'),
        'Gift ID': rawGiftId ? `${src.preset}:${rawGiftId}` : '',
        Campaign: get(row, 'campaign'),
        Fund: get(row, 'fund'),
        Appeal: get(row, 'appeal'),
        'Gift Type':
          src.preset === 'matching_gift' && !get(row, 'gift_type') ? 'Gift' : get(row, 'gift_type'),
        'Payment Method': get(row, 'payment_method'),
        Note: get(row, 'message'),
        __source_preset: src.preset,
      });
    }
  }

  return summarizeAndCollapseRows(
    CANONICAL_HEADERS,
    unifiedRows,
    overrideMapping ?? CANONICAL_MAPPING,
    detectedPresets,
    'generic',
  );
}

function summarizeAndCollapseRows(
  headers: string[],
  rows: Array<Record<string, unknown>>,
  mapping: DonorImportMapping,
  detectedPresets: DonorCsvPresetId[],
  defaultPreset: DonorCsvPresetId,
): PreparedMultiSourceDataset {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x);
    if (p === undefined) return (parent.set(x, x), x);
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  const union = (a: string, b: string) => {
    const [ra, rb] = [find(a), find(b)];
    if (ra !== rb) parent.set(rb, ra);
  };
  const get = (row: Record<string, unknown>, k: keyof DonorImportMapping): string =>
    mapping[k] ? String(row[mapping[k]!] ?? '').trim() : '';

  let rawRows = 0;
  const indexed = rows.map((row) => {
    const vals = headers.map((h) => String(row[h] ?? '').trim());
    if (vals.every((v) => v === '')) {
      return {
        row,
        preset: defaultPreset,
        validGift: false,
        txId: null,
        amount: null,
        date: null,
        cid: null,
        emails: [] as string[],
        fullName: '',
        zip: null,
        phone: null,
      };
    }
    rawRows += 1;
    const preset = (row.__source_preset as DonorCsvPresetId | undefined) ?? defaultPreset;
    const isTotals = vals.some((v) => /^(grand\s+)?(sub)?totals?:?$/i.test(v));
    const [amount, date] = [
      cleanCurrencyCell(get(row, 'amount')),
      cleanDateCell(get(row, 'created_at')),
    ];
    const fullName =
      get(row, 'donor_name') ||
      [get(row, 'first_name'), get(row, 'last_name')].filter(Boolean).join(' ').trim();
    const orgName = get(row, 'org_name');
    const emails = Array.from(
      new Set(
        [normEmail(get(row, 'donor_email')), normEmail(get(row, 'email_work'))].filter(
          (e): e is string => Boolean(e),
        ),
      ),
    );
    const cid = get(row, 'constituent_id') || null;
    const hasPerson = Boolean(fullName || orgName || emails.length > 0 || cid);
    return {
      row,
      preset,
      validGift: !isTotals && hasPerson && amount !== null && amount > 0 && Boolean(date),
      txId: get(row, 'source_gift_id') || null,
      amount,
      date,
      cid,
      emails,
      fullName: fullName || orgName,
      zip: normZip(get(row, 'address_zip')),
      phone: normPhone(get(row, 'phone')),
    };
  });

  indexed.forEach((item, idx) => {
    if (!item.validGift) return;
    const node = `row:${idx}`;
    find(node);
    item.emails.forEach((em) => union(node, `email:${em}`));
    if (item.cid) union(node, `cid:${item.cid}`);
    const nk = normName(item.fullName);
    if (nk && item.zip) union(node, `name_zip:${nk}:${item.zip}`);
    if (nk && item.phone) union(node, `name_phone:${nk}:${item.phone}`);
  });

  const rootCid = new Map<string, string>();
  indexed.forEach((item, idx) => {
    if (!item.validGift) return;
    const root = find(`row:${idx}`);
    if (item.cid && !rootCid.has(root)) rootCid.set(root, item.cid);
  });
  indexed.forEach((item, idx) => {
    if (!item.validGift) return;
    const root = find(`row:${idx}`);
    if (!rootCid.has(root) && item.emails.length === 0 && (item.zip || item.phone))
      rootCid.set(root, `dedup:${root}`);
  });

  const [seenTx, roots] = [new Set<string>(), new Set<string>()];
  const keptRows: Array<Record<string, unknown>> = [];
  let [duplicatesCollapsed, matchingGiftRows, cleanedGifts] = [0, 0, 0];

  indexed.forEach((item, idx) => {
    if (!item.validGift) {
      keptRows.push(item.row);
      return;
    }
    const root = find(`row:${idx}`);
    const txKey = item.txId
      ? `tx:${item.preset}:${item.txId.toLowerCase()}`
      : `sig:${item.preset}:${root}:${item.date}:${Math.round((item.amount ?? 0) * 100)}`;
    if (seenTx.has(txKey)) {
      duplicatesCollapsed += 1;
      return;
    }
    seenTx.add(txKey);
    roots.add(root);
    cleanedGifts += 1;
    if (item.preset === 'matching_gift') matchingGiftRows += 1;
    const cidHeader = mapping.constituent_id;
    const sharedCid = rootCid.get(root);
    const unifyEmailLess =
      Boolean(cidHeader && sharedCid) &&
      (!String(item.row[cidHeader!] ?? '').trim() ||
        (item.emails.length === 0 && Boolean(item.zip || item.phone)));
    keptRows.push(unifyEmailLess ? { ...item.row, [cidHeader!]: sharedCid } : item.row);
  });

  return {
    mergedHeaders: headers,
    cleanedRows: keptRows,
    mapping,
    summary: {
      rawRows,
      cleanedGifts,
      deduplicatedConstituents: roots.size,
      duplicatesCollapsed,
      matchingGiftRows,
      detectedPresets,
    },
  };
}
