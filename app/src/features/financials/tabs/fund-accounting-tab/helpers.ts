export const getTypeColor = (type: string) => {
  if (type === 'temporarily' || type === 'temporarily_restricted') return '#F59E0B';
  if (type === 'permanently' || type === 'permanently_restricted') return '#8B5CF6';
  if (type === 'unclassified') return '#94a3b8';
  return '#22C55E';
};

export const getTypeLabel = (type: string) => {
  if (type === 'temporarily' || type === 'temporarily_restricted') {
    return 'With Donor Restrictions (Temp/Purpose)';
  }
  if (type === 'permanently' || type === 'permanently_restricted') {
    return 'With Donor Restrictions (Perpetual)';
  }
  if (type === 'unclassified') return 'Unclassified (ledger)';
  return 'Without Donor Restrictions';
};

/** Short pill label for ledger rows. */
export const getRestrictionPill = (type: string) => {
  if (type === 'temporarily' || type === 'temporarily_restricted') return 'Restricted';
  if (type === 'permanently' || type === 'permanently_restricted') return 'Perpetual';
  if (type === 'unclassified') return 'Unclassified';
  return 'Unrestricted';
};

export const formatMoney = (n: number | null | undefined): string => {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const value = Number(n);
  const abs = Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 0 });
  return `${value < 0 ? '-' : ''}$${abs}`;
};

export const classLabel = (fundClass: string | null | undefined): string => {
  if (!fundClass) return 'Unclassified';
  return getTypeLabel(fundClass);
};
