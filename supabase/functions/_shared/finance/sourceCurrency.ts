export const FINANCE_SOURCE_MAPPING_VERSION = 'finance-source-currency-v1';

export function sourceCurrencyFields(value: unknown, field: string) {
  const currency =
    typeof value === 'string' && /^[A-Za-z]{3}$/.test(value) ? value.toUpperCase() : null;
  return {
    currency,
    mapping_version: FINANCE_SOURCE_MAPPING_VERSION,
    reconciliation_meta: {
      amount_unit: 'major',
      currency_evidence: {
        field,
        value: typeof value === 'string' ? value : null,
        status: currency ? 'provider_record' : 'unknown',
      },
      reconciliation_status: 'unreconciled',
    },
  };
}

export function sourceMajorAmount(value: unknown, precision: 12 | 15 = 12): number {
  const amount =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^[+-]?\d+(?:\.\d{1,2}0*)?$/.test(value)
        ? Number(value)
        : NaN;
  if (
    !Number.isFinite(amount) ||
    Math.abs(amount) > 10 ** (precision - 2) - 0.01 ||
    Math.round(amount * 100) / 100 !== amount
  ) {
    throw new Error(`Source major-unit amount cannot be represented as numeric(${precision},2)`);
  }
  return amount === 0 ? 0 : amount;
}
