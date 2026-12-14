/**
 * Format a funding amount into a human-readable string.
 *
 * Examples:
 *   2_000_000   → "$2M"
 *   2_500_000   → "$2.5M"
 *   500_000     → "$500K"
 *   75_000      → "$75K"
 *   1_200       → "$1.2K"
 *   500         → "$500"
 *   10_000_000  → "$10M"
 *   1_000_000_000 → "$1B"
 */
export const formatFundingAmount = (amount) => {
  if (amount == null || isNaN(amount)) return 'Variable';

  const num = Number(amount);

  if (num >= 1_000_000_000) {
    const val = num / 1_000_000_000;
    return `$${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}B`;
  }

  if (num >= 1_000_000) {
    const val = num / 1_000_000;
    return `$${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}M`;
  }

  if (num >= 1_000) {
    const val = num / 1_000;
    return `$${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')}K`;
  }

  return `$${num.toLocaleString()}`;
};
