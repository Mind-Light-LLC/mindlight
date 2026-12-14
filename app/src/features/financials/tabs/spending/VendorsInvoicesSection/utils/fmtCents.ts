/** Amounts stored in cents in DB — display in dollars */
export function fmtCents(cents: number | null | undefined): string {
  return `$${((cents || 0) / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
