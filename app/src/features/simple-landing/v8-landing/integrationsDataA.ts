export type IntegrationKey =
  | 'salesforce'
  | 'hubspot'
  | 'blackbaud'
  | 'keela'
  | 'quickbooks'
  | 'stripe'
  | 'givebutter'
  | 'everyorg'
  | 'submittable'
  | 'apricot'
  | 'monday'
  | 'googledrive'
  | 'csv'
  | 'context'
  | 'memory'
  | 'staff';

export type CitationWorkspaceRoom =
  'home' | 'finances' | 'grants' | 'donors' | 'programs' | 'events' | 'compliance';

export type QuotePart = string | { pill: 1 | 2 | 3; label: string };

export interface ProvenanceRowSpec {
  label: string;
  val: string;
  room: CitationWorkspaceRoom;
}

export interface IntegrationMeta {
  key: IntegrationKey;
  shortLabel: string;
  title: string;
  color: string;
  sx: string;
  sy: string;
  laneY: number;
  outY: number;
  rooms: string;
  pulledRows: Array<[string, string]>;
  quoteParts: QuotePart[];
  provCards: [ProvenanceRowSpec, ProvenanceRowSpec, ProvenanceRowSpec];
}

export const INTEGRATIONS_A: ReadonlyArray<IntegrationMeta> = [
  {
    key: 'salesforce',
    shortLabel: 'Salesforce',
    title: 'Salesforce',
    color: '#00a1e0',
    sx: '6%',
    sy: '8%',
    laneY: 24,
    outY: 44,
    rooms: 'Used in Donors, Grants, and Home',
    pulledRows: [
      ['Contacts & households', '1,482 matched'],
      ['Opportunities & Q2 gift payments', '214 gifts'],
      ['GAU fund & campaign allocations', '6 active funds'],
    ],
    quoteParts: [
      'Across Q2, synced Salesforce giving totaled ',
      { pill: 1, label: '$48,200 [1]' },
      ', with ',
      { pill: 2, label: '$22,100 [2]' },
      ' assigned to Restricted GAU §3 across ',
      { pill: 3, label: '1,482 households [3]' },
      '.',
    ],
    provCards: [
      { label: '[1] Salesforce · 214 Q2 gifts', val: '$48,200', room: 'donors' },
      { label: '[2] Restricted Fund · Award MLF-014 §3', val: '$22,100', room: 'grants' },
      { label: '[3] Household records matched', val: '1,482', room: 'donors' },
    ],
  },
  {
    key: 'hubspot',
    shortLabel: 'HubSpot',
    title: 'HubSpot',
    color: '#ff7a59',
    sx: '29%',
    sy: '11%',
    laneY: 24,
    outY: 44,
    rooms: 'Used in Donors and Home',
    pulledRows: [
      ['Supporter contacts & foundation orgs', '3,120 contacts'],
      ['Major gift & grant stages', '18 open'],
      ['Email lists & last-touch dates', 'Synced daily'],
    ],
    quoteParts: [
      'HubSpot flagged ',
      { pill: 1, label: '14 lapsed donors [1]' },
      ' who previously gave ',
      { pill: 2, label: '$19,400 [2]' },
      ', plus ',
      { pill: 3, label: '3 employer matches [3]' },
      ' still open.',
    ],
    provCards: [
      { label: '[1] HubSpot · Over 11 months since last gift', val: '14 donors', room: 'donors' },
      { label: '[2] Prior giving across those households', val: '$19,400', room: 'donors' },
      { label: '[3] Open corporate match pledges', val: '3 matches', room: 'finances' },
    ],
  },
  {
    key: 'blackbaud',
    shortLabel: 'Blackbaud',
    title: "Blackbaud Raiser's Edge & FE",
    color: '#007398',
    sx: '53%',
    sy: '7%',
    laneY: 24,
    outY: 80,
    rooms: 'Used in Donors, Finances, and Grants',
    pulledRows: [
      ['Constituents, soft credits & split gifts', '940 records'],
      ['Appeals, packages & tribute notes', '12 appeals'],
      ['Restricted & unrestricted fund classes', '$410.5K total'],
    ],
    quoteParts: [
      'Blackbaud synced ',
      { pill: 1, label: '$64,800 [1]' },
      ' in major gifts, reconciled against ',
      { pill: 2, label: '$226,100 [2]' },
      ' in restricted funds with ',
      { pill: 3, label: '$0 difference [3]' },
      '.',
    ],
    provCards: [
      { label: "[1] Raiser's Edge · Major gift splits", val: '$64,800', room: 'donors' },
      { label: '[2] Financial Edge · Restricted funds', val: '$226,100', room: 'finances' },
      { label: '[3] Development vs. finance check', val: '$0 diff', room: 'compliance' },
    ],
  },
  {
    key: 'keela',
    shortLabel: 'Keela',
    title: 'Keela',
    color: '#6c3ce9',
    sx: '77%',
    sy: '11%',
    laneY: 24,
    outY: 44,
    rooms: 'Used in Donors and Grants',
    pulledRows: [
      ['Contact profiles & households', '1,190 contacts'],
      ['Donations, in-kind gifts & receipts', '680 gifts'],
      ['Volunteer shift hours by program', '410 hours'],
    ],
    quoteParts: [
      'Keela records show ',
      { pill: 1, label: '680 donations [1]' },
      ' and ',
      { pill: 2, label: '410 volunteer hours [2]' },
      ', with ',
      { pill: 3, label: '37 shared households [3]' },
      ' combined after review.',
    ],
    provCards: [
      { label: '[1] Keela · Historical donations', val: '680 gifts', room: 'donors' },
      { label: '[2] Keela · Logged volunteer hours', val: '410 hrs', room: 'programs' },
      { label: '[3] Confirmed household merges', val: '37 merged', room: 'donors' },
    ],
  },
  {
    key: 'quickbooks',
    shortLabel: 'QuickBooks',
    title: 'QuickBooks',
    color: '#2ca01c',
    sx: '10%',
    sy: '33%',
    laneY: 54,
    outY: 80,
    rooms: 'Used in Finances, Grants, and Home',
    pulledRows: [
      ['Operating checking, savings & reserves', '$410,500'],
      ['Restricted grant classes vs. operating', '4 classes'],
      ['Vendor bills, deposits & payroll splits', 'Synced'],
    ],
    quoteParts: [
      'QuickBooks shows ',
      { pill: 1, label: '$184,400 unrestricted [1]' },
      ' (5.4 months runway) and ',
      { pill: 2, label: '$226,100 restricted [2]' },
      ', with ',
      { pill: 3, label: '$1,420 [3]' },
      ' waiting on pantry approval.',
    ],
    provCards: [
      { label: '[1] QuickBooks · Unrestricted operating cash', val: '$184,400', room: 'finances' },
      { label: '[2] QuickBooks · Restricted grant classes', val: '$226,100', room: 'grants' },
      { label: '[3] Bill #1094 · East Bay Foods', val: '$1,420', room: 'home' },
    ],
  },
  {
    key: 'stripe',
    shortLabel: 'Stripe & Plaid',
    title: 'Stripe & Plaid',
    color: '#635bff',
    sx: '34%',
    sy: '30%',
    laneY: 54,
    outY: 80,
    rooms: 'Used in Finances and Donors',
    pulledRows: [
      ['Live bank checking & reserve balances', 'Updated 6m ago'],
      ['One-time & recurring online donations', '$4,920 / mo'],
      ['Settled payouts matched to bank deposits', 'Reconciled'],
    ],
    quoteParts: [
      'Plaid confirmed ',
      { pill: 1, label: '$410,500 in cash [1]' },
      ' this morning and matched ',
      { pill: 2, label: '$4,920/mo [2]' },
      ' in recurring Stripe gifts with ',
      { pill: 3, label: '0 stored credentials [3]' },
      '.',
    ],
    provCards: [
      { label: '[1] Plaid · Checking and reserve cash', val: '$410,500', room: 'finances' },
      { label: '[2] Stripe · Active monthly donors', val: '$4,920/mo', room: 'donors' },
      { label: '[3] Bank & card credentials stored', val: '0', room: 'compliance' },
    ],
  },
  {
    key: 'givebutter',
    shortLabel: 'Givebutter',
    title: 'Givebutter',
    color: '#e09f00',
    sx: '57%',
    sy: '35%',
    laneY: 54,
    outY: 44,
    rooms: 'Used in Donors and Finances',
    pulledRows: [
      ['Online donations, fees & net payouts', '312 gifts'],
      ['Campaign pages & event tickets', '4 campaigns'],
      ['Monthly recurring donor plans', '46 donors'],
    ],
    quoteParts: [
      'Spring Pantry Drive brought in ',
      { pill: 1, label: '$28,650 gross [1]' },
      ' on Givebutter across ',
      { pill: 2, label: '46 monthly donors [2]' },
      ', matching ',
      { pill: 3, label: '$27,910 net [3]' },
      ' deposited.',
    ],
    provCards: [
      { label: '[1] Givebutter · Spring Pantry Drive', val: '$28,650', room: 'events' },
      { label: '[2] Givebutter · Monthly recurring plans', val: '46 / mo', room: 'donors' },
      { label: '[3] Net payout matched to checking', val: '$27,910', room: 'finances' },
    ],
  },
  {
    key: 'everyorg',
    shortLabel: 'Every.org',
    title: 'Every.org',
    color: '#00a37f',
    sx: '80%',
    sy: '32%',
    laneY: 54,
    outY: 44,
    rooms: 'Used in Donors and Finances',
    pulledRows: [
      ['ACH disbursement batches & dates', '12 batches'],
      ['Donor-advised fund (DAF) & stock gifts', '$34,500'],
      ['Tax receipt already-sent status', 'Tracked'],
    ],
    quoteParts: [
      'Every.org sent ',
      { pill: 1, label: '$34,500 [1]' },
      ' across DAF and stock gifts, including Elena Vance’s ',
      { pill: 2, label: '$5,000 gift [2]' },
      ' with ',
      { pill: 3, label: 'receipt #4821 [3]' },
      ' on file.',
    ],
    provCards: [
      { label: '[1] Every.org · Q2 DAF & stock batch', val: '$34,500', room: 'finances' },
      { label: '[2] Gift #4821 · Oak St. Food Pantry', val: '$5,000', room: 'donors' },
      { label: '[3] Every.org 501(c)(3) receipt status', val: 'Sent', room: 'compliance' },
    ],
  },
];
