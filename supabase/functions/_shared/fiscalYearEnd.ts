/** Configured fiscal calendar, which may still be the workspace default. */
export function readFiscalYearEnd(row: Record<string, unknown>, asOf: Date): string | null {
  for (const key of ['fiscal_year_end', 'fiscalYearEnd']) {
    const value = row[key];
    if (typeof value !== 'string') continue;
    const match = value.trim().match(/^(?:(\d{4})-)?(\d{2})-(\d{2})(?:T.*)?$/);
    if (!match) continue;
    const month = Number(match[2]);
    const day = Number(match[3]);
    const year = match[1] ? Number(match[1]) : 2000;
    if (
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
    ) {
      return `${match[2]}-${match[3]}`;
    }
  }

  const startMonth = row.fiscal_year_start_month;
  if (
    typeof startMonth !== 'number' ||
    !Number.isInteger(startMonth) ||
    startMonth < 1 ||
    startMonth > 12
  ) {
    return null;
  }
  if (!Number.isFinite(asOf.getTime())) return null;
  const endMonth = startMonth === 1 ? 12 : startMonth - 1;
  const endYear =
    asOf.getUTCFullYear() + (startMonth !== 1 && asOf.getUTCMonth() + 1 >= startMonth ? 1 : 0);
  const day = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
  return `${String(endMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
