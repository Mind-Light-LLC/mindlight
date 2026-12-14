import { fmt } from '../tabs/income/DonationRow';

export const fmtCompact = (n: number) => {
  if (n >= 1000000) return `$${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
  return fmt(n);
};
