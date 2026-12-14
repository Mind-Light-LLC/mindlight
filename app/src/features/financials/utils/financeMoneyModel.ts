import {
  FINANCE_AMOUNT_CONTRACTS,
  type FinanceCurrencyEvidence,
  type FinanceCurrencyScale,
  type FinanceMoneyInput,
  type FinanceMoneyIssue,
  type FinanceMoneyValue,
} from './financeMoneyContract';

// SIX ISO 4217 List One, published 2026-01-01. Denomination is not provider support.
const DENOMINATIONS: ReadonlyArray<readonly [FinanceCurrencyScale, ReadonlySet<string>]> = [
  [0, new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF'.split(' '))],
  [
    2,
    new Set(
      (
        'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW ' +
        'CNY COP COU CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF ' +
        'IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK ' +
        'MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP ' +
        'SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU UZS VED VES WST XAD XCD XCG YER ZAR ZMW ZWG'
      ).split(' '),
    ),
  ],
  [3, new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '))],
  [4, new Set('CLF UYW'.split(' '))],
];
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const DECIMAL_NUMBER_LIMIT = { 0: 2 ** 53, 2: 2 ** 46, 3: 2 ** 43, 4: 2 ** 39 } as const;

export function financeCurrencyCode(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z]{3}$/i.test(value) ? value.toUpperCase() : null;
}

export function financeCurrencyScale(value: unknown): FinanceCurrencyScale | null {
  const code = financeCurrencyCode(value);
  return code ? (DENOMINATIONS.find(([, codes]) => codes.has(code))?.[0] ?? null) : null;
}

export function hasFinanceCurrencyEvidence(value: FinanceCurrencyEvidence): boolean {
  return (
    value === 'provider_record' || value === 'manual_entry' || value === 'source_configuration'
  );
}

export interface FinanceDecimalResult {
  units: bigint | null;
  issue: 'invalid_amount' | 'fraction_precision' | 'unsafe_number' | null;
}

export function parseFinanceDecimal(
  value: unknown,
  scale: FinanceCurrencyScale,
): FinanceDecimalResult {
  if ((typeof value !== 'string' && typeof value !== 'number') || ![0, 2, 3, 4].includes(scale)) {
    return { units: null, issue: 'invalid_amount' };
  }
  const text = String(value);
  if (text.length > 100 || !/^[+-]?\d+(?:\.\d+)?$/.test(text)) {
    return { units: null, issue: 'invalid_amount' };
  }
  const negative = text.startsWith('-');
  const [whole, rawFraction = ''] = text.replace(/^[+-]/, '').split('.');
  const fraction = rawFraction.replace(/0+$/, '');
  if (fraction.length > scale) return { units: null, issue: 'fraction_precision' };
  const magnitude = BigInt(whole + fraction.padEnd(scale, '0'));
  // Above this limit adjacent decimal amounts can already share one JavaScript number.
  if (typeof value === 'number' && Math.abs(value) >= DECIMAL_NUMBER_LIMIT[scale])
    return { units: null, issue: 'unsafe_number' };
  return { units: negative ? -magnitude : magnitude, issue: null };
}

export function normalizeFinanceMoney(source: FinanceMoneyInput): FinanceMoneyValue {
  const contract = Object.prototype.hasOwnProperty.call(
    FINANCE_AMOUNT_CONTRACTS,
    source.sourceField,
  )
    ? FINANCE_AMOUNT_CONTRACTS[source.sourceField]
    : null;
  const currency = financeCurrencyCode(source.currency);
  const currencyScale = financeCurrencyScale(source.currency);
  const issues: FinanceMoneyIssue[] = [];
  let amountMinor: number | null = null;
  if (!contract) issues.push('invalid_source');
  if (
    ![source.id, source.nonprofitId, source.sourceReadId].every(
      (value) => typeof value === 'string' && value.trim(),
    )
  ) {
    issues.push('missing_lineage');
  }
  if (!currency) issues.push('currency_unknown');
  else if (currencyScale === null) issues.push('currency_unsupported');
  if (!hasFinanceCurrencyEvidence(source.currencyEvidence))
    issues.push('currency_evidence_missing');
  if (contract) {
    const parsed = parseFinanceDecimal(source.amount, contract.storedFractionDigits);
    if (parsed.issue)
      issues.push(parsed.issue === 'fraction_precision' ? 'storage_precision' : parsed.issue);
    if (parsed.units !== null) {
      if (
        parsed.units < BigInt(contract.minStorageUnits) ||
        parsed.units > BigInt(contract.maxStorageUnits)
      ) {
        issues.push('storage_range');
      } else if (currencyScale !== null) {
        const exponent = currencyScale - contract.persistedScale - contract.storedFractionDigits;
        const divisor = 10n ** BigInt(Math.max(0, -exponent));
        if (parsed.units % divisor !== 0n) issues.push('currency_precision');
        else {
          const minor = (parsed.units * 10n ** BigInt(Math.max(0, exponent))) / divisor;
          if (minor < -MAX_SAFE || minor > MAX_SAFE) issues.push('unsafe_amount');
          else amountMinor = Number(minor);
        }
      }
    }
  }
  return {
    source,
    contract,
    currency,
    currencyScale,
    issues,
    status: issues.length ? 'withheld' : 'known',
    amountMinor: issues.length ? null : amountMinor,
  };
}
