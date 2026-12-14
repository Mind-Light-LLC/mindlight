export const formatCurrency = (amt) => {
  if (amt >= 1000000) return `$${(amt / 1000000).toFixed(1)}M`;
  if (amt >= 1000) return `$${(amt / 1000).toFixed(0)}K`;
  return `$${amt.toLocaleString()}`;
};
