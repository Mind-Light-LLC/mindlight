export const safeArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const formatCompactNumber = (value?: number | null) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(
    Number(value || 0),
  );
