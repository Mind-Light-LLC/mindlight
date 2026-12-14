export interface IntegrationSpec {
  id: string;
  name: string;
  category: string;
  accent: string;
  syncMode: string;
  why: string;
  xPct: number;
  yPct: number;
}

export const ECOSYSTEM_INTEGRATIONS: ReadonlyArray<IntegrationSpec> = [
  {
    id: 'plaid',
    name: 'Plaid',
    category: 'Banking',
    accent: '#6ee7b7',
    syncMode: 'Read-only live',
    why: 'Tracks real-time operating cash and runway across bank accounts without manual CSV exports.',
    xPct: 16,
    yPct: 18,
  },
  {
    id: 'quickbooks',
    name: 'QuickBooks',
    category: 'Accounting',
    accent: '#34d399',
    syncMode: 'Class-level sync',
    why: 'Keeps restricted grant classes, vendor bills, and functional expenses reconciled automatically.',
    xPct: 50,
    yPct: 11,
  },
  {
    id: 'givebutter',
    name: 'Givebutter',
    category: 'Donors',
    accent: '#f472b6',
    syncMode: 'Webhook + tie-out',
    why: 'Triggers 48-hour personalized thank-you drafts and instant IRS 501(c)(3) receipts.',
    xPct: 84,
    yPct: 18,
  },
  {
    id: 'stripe',
    name: 'Stripe',
    category: 'Payments',
    accent: '#a78bfa',
    syncMode: 'Live payout tie-out',
    why: 'Matches recurring gifts and sponsorships directly to bank deposits with zero manual entry.',
    xPct: 11,
    yPct: 50,
  },
  {
    id: 'submittable',
    name: 'Submittable',
    category: 'Grants',
    accent: '#c084fc',
    syncMode: 'Deadline & draft sync',
    why: 'Tracks NOFO deadlines and prepares citation-grounded grant narratives ready for ED sign-off.',
    xPct: 89,
    yPct: 50,
  },
  {
    id: 'gdrive',
    name: 'Google Drive',
    category: 'Memory & Files',
    accent: '#fbbf24',
    syncMode: 'Indexed with citations',
    why: 'Indexes Form 990s, award agreements, and intake sheets so every Phil answer links to its source.',
    xPct: 18,
    yPct: 82,
  },
  {
    id: 'eventbrite',
    name: 'Eventbrite',
    category: 'Events & Shifts',
    accent: '#fb923c',
    syncMode: 'Roster & RSVP sync',
    why: 'Syncs community supper RSVPs and volunteer shift attendance straight into donor and program logs.',
    xPct: 40,
    yPct: 89,
  },
  {
    id: 'apple-wallet',
    name: 'Apple Wallet',
    category: 'Passes',
    accent: '#5eead4',
    syncMode: 'Live .pkpass',
    why: 'Gives volunteers and beneficiaries 1-tap QR check-in passes with private, live schedule updates.',
    xPct: 64,
    yPct: 89,
  },
  {
    id: 'imessage',
    name: 'iMessage',
    category: 'Mobile Phil',
    accent: '#38bdf8',
    syncMode: '2-way text with Phil',
    why: 'Lets staff, board, funders, donors, and families check numbers, send photos, and approve work by text.',
    xPct: 84,
    yPct: 81,
  },
  {
    id: 'blackbaud',
    name: 'Blackbaud',
    category: 'Nonprofit CRM',
    accent: '#00a8e1',
    syncMode: 'Constituent & gift sync',
    why: 'Unifies Raiser’s Edge gift histories and pledge schedules into one clean, citation-ready record.',
    xPct: 24,
    yPct: 32,
  },
  {
    id: 'fluxx',
    name: 'Instrumentl',
    category: 'Grant Tracking',
    accent: '#ef4444',
    syncMode: 'Award & deadline sync',
    why: 'Connects foundation grant pipelines, deadlines, and grantee progress reports without re-keying.',
    xPct: 76,
    yPct: 32,
  },
  {
    id: 'benevity',
    name: 'Zeffy',
    category: 'Zero-Fee Giving',
    accent: '#ec4899',
    syncMode: 'Gift & ticket sync',
    why: 'Reconciles zero-fee donations, event tickets, and settlement payouts directly to your ledger.',
    xPct: 50,
    yPct: 32,
  },
  {
    id: 'bloomerang',
    name: 'Bloomerang',
    category: 'Donor Retention',
    accent: '#84cc16',
    syncMode: 'Donor & campaign sync',
    why: 'Keeps donor retention cohorts, major-gift moves, and stewardship follow-ups aligned with Phil.',
    xPct: 24,
    yPct: 68,
  },
  {
    id: 'foundant',
    name: 'Foundant',
    category: 'Grant Lifecycle',
    accent: '#0ea5e9',
    syncMode: 'LOI & compliance sync',
    why: 'Pulls foundation deadlines, LOI requirements, and renewal compliance packets into your grant calendar.',
    xPct: 76,
    yPct: 68,
  },
  {
    id: 'salesforce',
    name: 'Salesforce Nonprofit',
    category: 'Nonprofit Cloud',
    accent: '#0284c7',
    syncMode: 'Bi-directional record sync',
    why: 'Brings household, program enrollment, and institutional funder objects into one governed workspace.',
    xPct: 50,
    yPct: 68,
  },
];

export interface StackWorkflowComparison {
  id: string;
  workflow: string;
  toolIds: readonly string[];
  todaySummary: string;
  mindLightRoom: string;
  mindLightSummary: string;
  modeTag: 'Replace or sync' | 'Connect read-only' | 'Built in';
}

export type OrgStackPresetId =
  'foodbank' | 'youth' | 'foundation' | 'corporate' | 'animal' | 'housing' | 'arts' | 'clinic';

export const ORG_STACK_PRESETS: ReadonlyArray<{
  id: OrgStackPresetId;
  label: string;
  highlightedIds: readonly string[];
}> = [
  {
    id: 'foodbank',
    label: 'Local Food Bank',
    highlightedIds: ['givebutter', 'gdrive', 'airtable', 'quickbooks', 'plaid', 'eventbrite'],
  },
  {
    id: 'youth',
    label: 'Youth & Family Center',
    highlightedIds: [
      'littlegreenlight',
      'submittable',
      'googleforms',
      'quickbooks',
      'gusto',
      'slack',
    ],
  },
  {
    id: 'foundation',
    label: 'Community Foundation',
    highlightedIds: ['blackbaud', 'foundant', 'candid', 'airtable', 'sageintacct', 'zoom'],
  },
  {
    id: 'corporate',
    label: 'Corporate CSR',
    highlightedIds: ['salesforce', 'submittable', 'monday', 'ramp', 'stripe', 'slack'],
  },
  {
    id: 'animal',
    label: 'Animal Rescue',
    highlightedIds: ['donorbox', 'gdrive', 'jotform', 'quickbooks', 'square', 'mailchimp'],
  },
  {
    id: 'housing',
    label: 'Housing & Shelter',
    highlightedIds: ['bloomerang', 'fluxx', 'docusign', 'plaid', 'billcom', 'twilio'],
  },
  {
    id: 'arts',
    label: 'Arts & Museum',
    highlightedIds: ['neoncrm', 'foundant', 'notion', 'stripe', 'eventbrite', 'brevo'],
  },
  {
    id: 'clinic',
    label: 'Community Health Clinic',
    highlightedIds: ['salesforce', 'submittable', 'typeform', 'xero', 'gusto', 'msteams'],
  },
];

export const TOOL_LABELS: Record<string, string> = {
  blackbaud: 'Blackbaud',
  bloomerang: 'Bloomerang',
  givebutter: 'Givebutter',
  salesforce: 'Salesforce',
  donorperfect: 'DonorPerfect',
  kindful: 'Kindful',
  neoncrm: 'Neon CRM',
  littlegreenlight: 'Little Green Light',
  hubspot: 'HubSpot',
  fluxx: 'Instrumentl',
  foundant: 'Foundant',
  submittable: 'Submittable',
  gdrive: 'Google Drive',
  candid: 'Candid',
  dropbox: 'Dropbox',
  notion: 'Notion',
  docusign: 'DocuSign',
  airtable: 'Airtable',
  asana: 'Asana',
  monday: 'Monday.com',
  googleforms: 'Google Forms',
  jotform: 'Jotform',
  typeform: 'Typeform',
  quickbooks: 'QuickBooks',
  plaid: 'Plaid',
  stripe: 'Stripe',
  benevity: 'Zeffy',
  billcom: 'Bill.com',
  ramp: 'Ramp',
  xero: 'Xero',
  gusto: 'Gusto',
  paypal: 'PayPal',
  square: 'Square',
  sageintacct: 'Sage Intacct',
  expensify: 'Expensify',
  eventbrite: 'Eventbrite',
  mailchimp: 'Mailchimp',
  classy: 'Classy',
  donorbox: 'Donorbox',
  slack: 'Slack',
  zoom: 'Zoom',
  twilio: 'Twilio',
  msteams: 'Microsoft Teams',
  brevo: 'Brevo',
  'apple-wallet': 'Apple Wallet',
  imessage: 'iMessage',
};

export const STACK_WORKFLOW_COMPARISONS: ReadonlyArray<StackWorkflowComparison> = [
  {
    id: 'donors',
    workflow: 'Fundraising & Donor CRM',
    toolIds: [
      'blackbaud',
      'bloomerang',
      'givebutter',
      'salesforce',
      'donorperfect',
      'kindful',
      'neoncrm',
      'littlegreenlight',
      'hubspot',
    ],
    todaySummary:
      'Separate donor databases, manual CSV exports for thank-you notes, and disconnected gift histories across campaigns.',
    mindLightRoom: 'Donors & Campaigns',
    mindLightSummary:
      'One live donor record with Phil drafting 48-hour thank-yous, IRS 501(c)(3) receipts, and major-gift follow-ups for approval.',
    modeTag: 'Replace or sync',
  },
  {
    id: 'grants',
    workflow: 'Grants & Foundation Portals',
    toolIds: [
      'fluxx',
      'foundant',
      'submittable',
      'gdrive',
      'candid',
      'dropbox',
      'notion',
      'docusign',
    ],
    todaySummary:
      'Copy-pasting outcomes across funder portals, hunting through Drive folders for attachments, and re-keying award budgets.',
    mindLightRoom: 'Grants & Cited Memory',
    mindLightSummary:
      'Phil tracks deadlines, drafts citation-backed narratives from your real files, and pauses for Executive Director sign-off.',
    modeTag: 'Replace or sync',
  },
  {
    id: 'programs',
    workflow: 'Programs, Casework & Meal Planning',
    toolIds: ['airtable', 'googleforms', 'jotform', 'typeform', 'monday', 'asana', 'docusign'],
    todaySummary:
      'Disconnected intake forms, pantry route spreadsheets, and manual meal-count logs copied into quarterly grant reports.',
    mindLightRoom: 'Programs & Community Care',
    mindLightSummary:
      'Casework intake, food bank meal planning, route rosters, and Zero-PII household counts synced live to grants and board reports.',
    modeTag: 'Replace or sync',
  },
  {
    id: 'finances',
    workflow: 'Banking, Ledger & Corporate Matching',
    toolIds: [
      'quickbooks',
      'plaid',
      'stripe',
      'benevity',
      'billcom',
      'ramp',
      'xero',
      'gusto',
      'paypal',
      'square',
      'sageintacct',
      'expensify',
    ],
    todaySummary:
      'Monthly spreadsheet tie-outs across bank feeds, restricted grant classes, payout fees, and corporate matching checks.',
    mindLightRoom: 'Finances & Restricted Funds',
    mindLightSummary:
      'Live read-only bank and ledger tie-outs, restricted class balances, and automatic corporate match tracking in one view.',
    modeTag: 'Connect read-only',
  },
  {
    id: 'community',
    workflow: 'Events, Shifts & Neighbor Outreach',
    toolIds: [
      'eventbrite',
      'mailchimp',
      'classy',
      'donorbox',
      'slack',
      'zoom',
      'twilio',
      'msteams',
      'brevo',
      'apple-wallet',
      'imessage',
    ],
    todaySummary:
      'Scattered RSVP lists, clipboards at check-in, and one-way email blasts that volunteers and families miss.',
    mindLightRoom: 'Events, Passes & Mobile Phil',
    mindLightSummary:
      '1-tap Apple Wallet passes for volunteers and neighbors plus 2-way iMessage check-ins synced straight to your workspace.',
    modeTag: 'Built in',
  },
];
