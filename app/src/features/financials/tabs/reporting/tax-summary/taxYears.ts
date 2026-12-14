/**
 * The tax years the card offers: the last five calendar years, newest first.
 * The current year is still open, so it is labelled "to date"; the default
 * choice is the most recent complete year, which is the one a person is
 * preparing acknowledgments and the filing for. Years are UTC calendar years,
 * the same bounds the report scope records.
 */
export interface TaxYearOption {
  /** The select value, the four-digit year. */
  key: string;
  label: string;
  year: number;
}

export function taxYears(now: Date = new Date(), count = 5): TaxYearOption[] {
  const current = now.getUTCFullYear();
  return Array.from({ length: count }, (_, i) => {
    const year = current - i;
    return { key: String(year), label: i === 0 ? `${year}, to date` : String(year), year };
  });
}

/** The most recent complete year: the second option, or the only one. */
export function defaultTaxYear(options: readonly TaxYearOption[]): TaxYearOption | undefined {
  return options[1] ?? options[0];
}
