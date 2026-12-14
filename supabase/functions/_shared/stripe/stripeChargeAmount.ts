import {
  financeCurrencyCode,
  financeCurrencyScale,
  type FinanceCurrencyScale,
} from '../finance/currencyDenomination.ts';

// Stripe charge semantics differ from ISO for MGA and compatibility ISK/UGX.
const ZERO_DECIMAL_CHARGES = new Set(
  'BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' '),
);
type StripeScale = 0 | 2;
type StripeAmountIssue =
  | 'currency_unknown'
  | 'invalid_provider_amount'
  | 'provider_scale_unverified'
  | 'currency_precision';
interface StripeSourceAmount {
  amount: unknown;
  currency: unknown;
}
export type StripeChargeAmount =
  | {
      status: 'known';
      source: StripeSourceAmount;
      currency: string;
      currencyScale: FinanceCurrencyScale;
      providerScale: StripeScale;
      amountMajor: string;
      amountMinor: string;
      issue: null;
    }
  | {
      status: 'withheld';
      source: StripeSourceAmount;
      currency: string | null;
      currencyScale: FinanceCurrencyScale | null;
      providerScale: StripeScale | null;
      amountMajor: null;
      amountMinor: null;
      issue: StripeAmountIssue;
    };

function chargeScale(
  currency: string | null,
  isoScale: FinanceCurrencyScale | null,
): StripeScale | null {
  if (!currency || isoScale === null) return null;
  if (ZERO_DECIMAL_CHARGES.has(currency)) return 0;
  if (currency === 'ISK' || currency === 'UGX' || isoScale === 2) return 2;
  return null;
}

export function parseStripeChargeAmount(amount: unknown, rawCurrency: unknown): StripeChargeAmount {
  const currency = financeCurrencyCode(rawCurrency);
  const currencyScale = financeCurrencyScale(rawCurrency);
  const providerScale = chargeScale(currency, currencyScale);
  const source = { amount, currency: rawCurrency };
  const withheld = (issue: StripeAmountIssue): StripeChargeAmount => ({
    status: 'withheld',
    source,
    currency,
    currencyScale,
    providerScale,
    amountMajor: null,
    amountMinor: null,
    issue,
  });
  if (!currency || currencyScale === null) return withheld('currency_unknown');
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0)
    return withheld('invalid_provider_amount');
  if (providerScale === null) return withheld('provider_scale_unverified');
  const units = BigInt(amount);
  const difference = currencyScale - providerScale;
  const divisor = 10n ** BigInt(Math.max(0, -difference));
  if (units % divisor !== 0n) return withheld('currency_precision');
  const minor = (units * 10n ** BigInt(Math.max(0, difference))) / divisor;
  const text = minor.toString().padStart(currencyScale + 1, '0');
  const major =
    currencyScale === 0 ? text : `${text.slice(0, -currencyScale)}.${text.slice(-currencyScale)}`;
  return {
    status: 'known',
    source,
    currency,
    currencyScale,
    providerScale,
    amountMajor: major,
    amountMinor: minor.toString(),
    issue: null,
  };
}
