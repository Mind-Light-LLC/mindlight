// ─── PRESET SEGMENTS ───────────────────────────────────────────────────
export const PRESETS = [
  {
    id: 'first-time',
    name: 'First-Time Donors',
    icon: 'sprout',
    description: 'Single gift — convert to recurring',
    filters: { giftCountRange: [1, 1] },
  },
  {
    id: 'major',
    name: 'Major Donors',
    icon: 'gem',
    description: '$1,000+ total giving',
    filters: { amountRange: [1000, Infinity] },
  },
  {
    id: 'lapsed',
    name: 'Lapsed Donors',
    icon: 'alert-triangle',
    description: 'No gift in 12+ months',
    filters: { recencyDays: [365, Infinity] },
  },
  {
    id: 'champions',
    name: 'Champions',
    icon: 'crown',
    description: 'Affinity score 80+',
    filters: { affinityTiers: ['champion'] },
  },
  {
    id: 'at-risk',
    name: 'At-Risk',
    icon: 'flame',
    description: 'Declining engagement — needs outreach',
    filters: { riskLevels: ['at-risk', 'lapsed'] },
  },
  {
    id: 'lybunt',
    name: 'LYBUNT',
    icon: 'calendar-clock',
    description: 'Gave last fiscal year, nothing this one',
    filters: { givingRecency: 'lybunt' },
  },
  {
    id: 'sybunt',
    name: 'SYBUNT',
    icon: 'history',
    description: 'Gave some prior year, nothing this one',
    filters: { givingRecency: 'sybunt' },
  },
  {
    id: 'recurring',
    name: 'Repeat Givers',
    icon: 'repeat',
    description: '3+ gifts — loyal base',
    filters: { giftCountRange: [3, Infinity] },
  },
];

// ─── DEFAULT FILTER STATE ──────────────────────────────────────────────
export const DEFAULT_FILTERS = {
  amountRange: [0, Infinity],
  giftCountRange: [0, Infinity],
  recencyDays: [0, Infinity],
  sources: [], // empty = all
  affinityTiers: [], // empty = all
  riskLevels: [], // empty = all
  hasCampaign: null, // null = any, true = has campaigns, false = no campaigns
  hasEmail: null, // null = any
  // Fiscal-year giving status. null = any. 'lybunt' is last fiscal year only;
  // 'sybunt' is any prior fiscal year and INCLUDES the LYBUNT donors. See
  // src/lib/fiscalYear.ts for why those two are not the same shape.
  givingRecency: null,
};
