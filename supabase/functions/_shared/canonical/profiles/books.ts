import type { ConnectorProfile } from '../profile.ts';

/**
 * The books: general ledger, chart of accounts, AP, and card spend.
 *
 * These seven had nowhere to land until NCM v1.1 added `account` and
 * `ledger_entry`. A general ledger row is neither a gift nor a service, and
 * forcing one into `gift` would have inflated revenue by every internal
 * transfer in the file, which is the silent-mismapping failure the whole model
 * exists to prevent.
 *
 * ── The two fields that make this nonprofit accounting ───────────────────────
 *
 * `restriction` on an account, and `functional_class` on an entry. Both are
 * mapped generously here with wide `from` lists, because the column names vary
 * more than anything else in this family: QuickBooks calls the functional split
 * a Class, Sage Intacct calls it a Dimension, Financial Edge calls it a Project.
 * They are the same fact and the model calls it one thing.
 *
 * Where an export genuinely does not carry them, the entry still lands and the
 * profile says so in `knownGaps`. A functional expense statement built from a
 * file that never had the split would be a fabrication, so the honest outcome
 * is an entry with the class absent and a person told why.
 *
 * ── Signs ────────────────────────────────────────────────────────────────────
 *
 * `amount` is deliberately signed rather than split into debit and credit
 * columns. Most of these exports emit one signed column; the two that emit a
 * debit/credit pair are noted in their gaps, because collapsing that pair
 * correctly needs the account's normal balance, which a single row does not
 * carry. Reading a credit as positive revenue is the expensive version of
 * getting this wrong.
 */

export const QUICKBOOKS_GENERAL_LEDGER: ConnectorProfile = {
  connector: 'quickbooks',
  exportName: 'General ledger report',
  signature: ['Transaction Type', 'Split'],
  objects: [
    {
      object: 'ledger_entry',
      externalIdFrom: ['Num', 'Transaction ID'],
      fields: [
        { to: 'posted_at', from: ['Date', 'Transaction Date'], transforms: [{ kind: 'date' }] },
        { to: 'amount', from: ['Amount'], transforms: [{ kind: 'money' }] },
        { to: 'account_name', from: ['Account', 'Account Full Name', 'Split'] },
        { to: 'counterparty_name', from: ['Name', 'Vendor', 'Customer', 'Payee'] },
        { to: 'memo', from: ['Memo/Description', 'Memo', 'Description'] },
        { to: 'reference', from: ['Num', 'Doc Num', 'Ref No.'] },
        { to: 'fund', from: ['Fund', 'Location'] },
        { to: 'program_name', from: ['Class', 'Project'] },
        {
          to: 'entry_type',
          from: ['Transaction Type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                deposit: 'deposit',
                'sales receipt': 'deposit',
                payment: 'payment',
                bill: 'bill',
                'bill payment': 'payment',
                'bill payment (check)': 'payment',
                check: 'expense',
                expense: 'expense',
                invoice: 'invoice',
                'journal entry': 'journal',
                transfer: 'transfer',
                'credit memo': 'refund',
                refund: 'refund',
              },
            },
          ],
        },
      ],
    },
  ],
  knownGaps: [
    'The functional expense split is read from the Class column. QuickBooks files that use Class for something else, such as branch or campus, will carry the wrong value, so confirm what Class means in your file before trusting a functional report.',
    'Donor restriction is not in this report. It lives on the chart of accounts, which imports separately.',
  ],
};

export const QUICKBOOKS_CHART_OF_ACCOUNTS: ConnectorProfile = {
  connector: 'quickbooks',
  exportName: 'Chart of accounts',
  signature: ['Account', 'Type', 'Detail Type'],
  objects: [
    {
      object: 'account',
      externalIdFrom: ['Account #', 'Account Number'],
      fields: [
        { to: 'name', from: ['Account', 'Account Name', 'Full Name'] },
        { to: 'number', from: ['Account #', 'Account Number'] },
        { to: 'balance', from: ['Balance', 'Balance Total'], transforms: [{ kind: 'money' }] },
        { to: 'is_active', from: ['Active', 'Status'], transforms: [{ kind: 'boolean' }] },
        {
          to: 'account_type',
          from: ['Type', 'Account Type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                bank: 'asset',
                'accounts receivable': 'asset',
                'other current asset': 'asset',
                'fixed asset': 'asset',
                'other asset': 'asset',
                'accounts payable': 'liability',
                'credit card': 'liability',
                'other current liability': 'liability',
                'long term liability': 'liability',
                equity: 'net_asset',
                income: 'revenue',
                'other income': 'revenue',
                expense: 'expense',
                'other expense': 'expense',
                'cost of goods sold': 'expense',
              },
            },
          ],
        },
        {
          to: 'restriction',
          from: ['Restriction', 'Net Asset Class'],
          transforms: [
            {
              kind: 'enum',
              values: {
                unrestricted: 'unrestricted',
                'without donor restrictions': 'unrestricted',
                'temporarily restricted': 'temporarily_restricted',
                'with donor restrictions': 'temporarily_restricted',
                'permanently restricted': 'permanently_restricted',
                endowment: 'permanently_restricted',
              },
            },
          ],
        },
      ],
    },
  ],
  knownGaps: [
    'QuickBooks has no native donor restriction field, so restriction only lands if your chart carries it as a column or you encode it in account names.',
    'Sub-account nesting is flattened. The parent link is not imported.',
  ],
};

export const XERO_ACCOUNT_TRANSACTIONS: ConnectorProfile = {
  connector: 'xero',
  exportName: 'Account transactions report',
  signature: ['Reference', 'Debit', 'Credit'],
  objects: [
    {
      object: 'ledger_entry',
      externalIdFrom: ['Transaction ID', 'Reference'],
      fields: [
        { to: 'posted_at', from: ['Date'], transforms: [{ kind: 'date', dayFirst: true }] },
        { to: 'amount', from: ['Net Amount', 'Amount', 'Debit'], transforms: [{ kind: 'money' }] },
        { to: 'account_name', from: ['Account', 'Account Name'] },
        { to: 'counterparty_name', from: ['Contact', 'Payee'] },
        { to: 'memo', from: ['Description', 'Details'] },
        { to: 'reference', from: ['Reference', 'Invoice Number'] },
        { to: 'program_name', from: ['Tracking Category 1', 'Tracking 1'] },
        { to: 'fund', from: ['Tracking Category 2', 'Tracking 2'] },
      ],
    },
  ],
  knownGaps: [
    'Xero emits separate Debit and Credit columns. Only the debit column is read, so credits land as blank rather than as negatives. Export the Net Amount column if your report offers it.',
    'Dates are read day-first, matching Xero defaults outside the US. A US-locale export will read 03/04 as 4 March.',
  ],
};

export const SAGE_INTACCT_GENERAL_LEDGER: ConnectorProfile = {
  connector: 'sageintacct',
  exportName: 'General ledger detail',
  signature: ['GL Account', 'Journal', 'Posting Date'],
  objects: [
    {
      object: 'ledger_entry',
      externalIdFrom: ['Record Number', 'Line Number'],
      fields: [
        { to: 'posted_at', from: ['Posting Date', 'Date'], transforms: [{ kind: 'date' }] },
        { to: 'amount', from: ['Amount', 'Transaction Amount'], transforms: [{ kind: 'money' }] },
        { to: 'account_name', from: ['GL Account', 'Account Title'] },
        { to: 'counterparty_name', from: ['Vendor', 'Customer', 'Employee'] },
        { to: 'memo', from: ['Memo', 'Description'] },
        { to: 'reference', from: ['Document Number', 'Journal'] },
        { to: 'fund', from: ['Fund', 'Restriction', 'Grant'] },
        { to: 'program_name', from: ['Program', 'Department', 'Location'] },
        {
          to: 'functional_class',
          from: ['Functional Expense', 'Function', 'Class'],
          transforms: [
            {
              kind: 'enum',
              values: {
                program: 'program',
                'program services': 'program',
                'management and general': 'management_general',
                'management & general': 'management_general',
                admin: 'management_general',
                administration: 'management_general',
                'general and administrative': 'management_general',
                fundraising: 'fundraising',
                development: 'fundraising',
              },
            },
          ],
        },
      ],
    },
  ],
  knownGaps: [
    'Intacct dimensions are org-specific. Fund, Program and Function are read from the dimension names most orgs use; if yours are named differently the values will not land.',
    'Statistical accounts and budget lines are not imported.',
  ],
};

export const BILL_AP: ConnectorProfile = {
  connector: 'billcom',
  exportName: 'Bills export',
  signature: ['Vendor Name', 'Invoice Number', 'Due Date'],
  objects: [
    {
      object: 'organization',
      externalIdFrom: ['Vendor ID'],
      fields: [
        { to: 'name', from: ['Vendor Name', 'Vendor'] },
        { to: 'kind', from: [], default: 'vendor' },
      ],
    },
    {
      object: 'ledger_entry',
      externalIdFrom: ['Bill ID', 'Invoice Number'],
      fields: [
        {
          to: 'posted_at',
          from: ['Invoice Date', 'Bill Date', 'Due Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'amount',
          from: ['Amount', 'Invoice Amount', 'Amount Due'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'counterparty_name', from: ['Vendor Name', 'Vendor'] },
        { to: 'account_name', from: ['Chart of Account', 'Account', 'Expense Account'] },
        { to: 'memo', from: ['Description', 'Memo'] },
        { to: 'reference', from: ['Invoice Number'] },
        { to: 'entry_type', from: [], default: 'bill' },
      ],
    },
  ],
  knownGaps: [
    'Approval history and who approved a bill are not imported.',
    'Line-item splits are collapsed into the bill total, so a bill charged across three programs lands as one entry.',
  ],
};

export const EXPENSIFY_REPORTS: ConnectorProfile = {
  connector: 'expensify',
  exportName: 'Expense report export',
  signature: ['Merchant', 'Report Name', 'Expense ID'],
  objects: [
    {
      object: 'ledger_entry',
      externalIdFrom: ['Expense ID', 'Transaction ID'],
      fields: [
        {
          to: 'posted_at',
          from: ['Timestamp', 'Date', 'Expense Date'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'amount', from: ['Amount', 'Converted Amount'], transforms: [{ kind: 'money' }] },
        { to: 'counterparty_name', from: ['Merchant', 'Vendor'] },
        { to: 'account_name', from: ['Category', 'GL Code'] },
        { to: 'program_name', from: ['Tag', 'Department', 'Project'] },
        { to: 'memo', from: ['Comment', 'Description'] },
        { to: 'reference', from: ['Report Name', 'Report ID'] },
        { to: 'entry_type', from: [], default: 'expense' },
      ],
    },
  ],
  knownGaps: [
    'Receipt images are not imported. Upload them separately if you need them readable.',
    'Reimbursement status is not carried, so a submitted expense and a paid one look the same.',
  ],
};

export const RAMP_TRANSACTIONS: ConnectorProfile = {
  connector: 'ramp',
  exportName: 'Transactions export',
  signature: ['Card Holder', 'Merchant Name', 'Transaction Date'],
  objects: [
    {
      object: 'ledger_entry',
      externalIdFrom: ['Transaction ID'],
      fields: [
        { to: 'posted_at', from: ['Transaction Date', 'Date'], transforms: [{ kind: 'date' }] },
        { to: 'amount', from: ['Amount', 'Amount (USD)'], transforms: [{ kind: 'money' }] },
        { to: 'counterparty_name', from: ['Merchant Name', 'Merchant'] },
        { to: 'account_name', from: ['Accounting Category', 'GL Account', 'Category'] },
        { to: 'program_name', from: ['Department', 'Project'] },
        { to: 'memo', from: ['Memo', 'Note', 'Description'] },
        { to: 'entry_type', from: [], default: 'expense' },
      ],
    },
  ],
  knownGaps: [
    'The card holder is not mapped to a person, because a staff roster is a different import and guessing the match would create duplicate people.',
    'Declined and pending transactions are included if present in the export, and are not distinguished from settled ones.',
  ],
};

export const BOOKS_PROFILES: readonly ConnectorProfile[] = [
  QUICKBOOKS_GENERAL_LEDGER,
  QUICKBOOKS_CHART_OF_ACCOUNTS,
  XERO_ACCOUNT_TRANSACTIONS,
  SAGE_INTACCT_GENERAL_LEDGER,
  BILL_AP,
  EXPENSIFY_REPORTS,
  RAMP_TRANSACTIONS,
];
