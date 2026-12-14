export interface IsoCurrencyOption {
  value: string;
  label: string;
}

function currencyCodes(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  if (typeof intl.supportedValuesOf === 'function') {
    const codes = intl.supportedValuesOf('currency').filter((code) => /^[A-Z]{3}$/.test(code));
    if (codes.length > 0) return codes;
  }
  return ['USD', 'CAD', 'EUR', 'GBP', 'MXN'];
}

function currencyName(code: string, names: Intl.DisplayNames | null): string {
  try {
    return names?.of(code) ?? code;
  } catch {
    return code;
  }
}

/** ISO 4217 codes the runtime knows, each labeled with its English name. */
export function isoCurrencyOptions(current?: string | null): IsoCurrencyOption[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(['en'], { type: 'currency' });
  } catch {
    names = null;
  }
  const options = currencyCodes().map((code) => ({
    value: code,
    label: `${code} (${currencyName(code, names)})`,
  }));
  const extra = current?.trim().toUpperCase() ?? '';
  if (extra && !options.some((option) => option.value === extra)) {
    options.unshift({ value: extra, label: extra });
  }
  return options;
}

export function isIsoCurrencyCode(value: string): boolean {
  return isoCurrencyOptions().some((option) => option.value === value.trim().toUpperCase());
}
