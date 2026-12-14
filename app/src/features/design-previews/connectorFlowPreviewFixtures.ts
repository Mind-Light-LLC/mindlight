import type { PhilMessage } from '@features/phil';

export const PREVIEW_NONPROFIT_ID = 'preview-monterey-youth';
export const SAMPLE_KEELA_CSV =
  'first_name,last_name,email,amount,received_date,fund,internal_memo\n' +
  'Maya,Chen,maya.chen@example.org,1250,2026-12-02,Youth Housing,Gala table host\n' +
  'Carlos,Rivera,c.rivera@example.org,500,2026-12-04,General Operating,Monthly sustainer\n' +
  'Elena,Patel,elena.p@example.org,2500,2026-12-05,Youth Mental Health,Restricted gift\n';

export const INITIAL_PREVIEW_MESSAGES: PhilMessage[] = [
  {
    role: 'user',
    content:
      'We run QuickBooks for our books, Chase via Plaid for banking, Bloomerang for major donors, Keela CSV exports from our gala, and SignUpGenius for volunteer shifts. Help us connect them.',
  },
  {
    role: 'assistant',
    shouldType: false,
    content:
      'Connect each tool below. Accounting and bank feeds stay on **Live Mirror** so upstream ledger edits and voids reconcile every 15 minutes; donor CRMs and exports default to **Port & Adopt** so Mind Light holds primary custody after import.',
  },
];

export const SWEEP_DELTA_PREVIEW_MESSAGE: PhilMessage = {
  role: 'assistant',
  shouldType: false,
  content:
    "**15-minute background sweep notice:** QuickBooks (`Live Mirror`) silently reconciled 3 new posted expenses and marked 1 voided check `voided_upstream` while keeping your Youth Housing grant tags intact. **Bloomerang** (`Port & Adopt`) reported **4 upstream constituent edits** while Mind Light holds primary custody; staged in your Connector Vault for review instead of overwriting your team's notes.",
};

export const ASK_PHIL_QUESTION_MESSAGE: PhilMessage = {
  role: 'user',
  content:
    'How much unrestricted cash do we have across Plaid and QuickBooks, and who gave through Bloomerang and Keela this week?',
};

export const ASK_PHIL_CITED_ANSWER_MESSAGE: PhilMessage = {
  role: 'assistant',
  shouldType: false,
  content: '',
  thinkingLog: [
    {
      toolInvocationId: 'step-qb',
      toolName: 'read_connected_source',
      label: 'reading QuickBooks & Plaid ledger rows',
      status: 'done',
      ok: true,
      toolClass: 'read',
      surface: 'Finances',
    },
    {
      toolInvocationId: 'step-crm',
      toolName: 'read_connected_source',
      label: 'reading Bloomerang & Keela gift records',
      status: 'done',
      ok: true,
      toolClass: 'read',
      surface: 'Donors',
    },
  ],
  blocks: [
    {
      kind: 'prose',
      markdown:
        'You have **$148,400** in unrestricted operating cash across Chase (**Plaid**) and **QuickBooks** (synced 4 minutes ago), holding out **$62,500** in donor-restricted Youth Mental Health and Youth Housing funds.',
    },
    {
      kind: 'metric',
      label: 'Available to operate',
      value: '$148,400',
      caption: '$210,900 cleared bank cash in Plaid minus $62,500 restricted funds in QuickBooks',
    },
    {
      kind: 'table',
      columns: ['Donor', 'Amount', 'Fund', 'Connected Source'],
      rows: [
        ['Dr. Priya Nair', '$5,000', 'General Operating', 'Bloomerang (API sync)'],
        ['Elena Patel', '$2,500', 'Youth Mental Health (Restricted)', 'Keela (CSV intake)'],
        ['Maya Chen', '$1,250', 'Youth Housing (Restricted)', 'Keela (CSV intake)'],
        ['David Kim', '$1,200', 'Youth Housing (Restricted)', 'Bloomerang (API sync)'],
      ],
    },
  ],
  sourceCitations: [
    {
      citationId: 'cit-qb',
      label: 'QuickBooks',
      sourceClass: 'verified_internal',
      raw: { kind: 'finance' },
    },
    {
      citationId: 'cit-plaid',
      label: 'Plaid',
      sourceClass: 'verified_internal',
      raw: { kind: 'finance' },
    },
    {
      citationId: 'cit-blm',
      label: 'Bloomerang',
      sourceClass: 'verified_internal',
      raw: { kind: 'donor' },
    },
    {
      citationId: 'cit-keela',
      label: 'Keela',
      sourceClass: 'verified_internal',
      raw: { kind: 'donor' },
    },
  ],
} as unknown as PhilMessage;
