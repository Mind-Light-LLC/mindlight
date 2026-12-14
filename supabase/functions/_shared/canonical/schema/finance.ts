import type { CanonicalObject } from './types.ts';

/**
 * The books: the chart of accounts and the entries posted against it.
 *
 * Added in NCM v1.1. The first fifteen objects covered who gives, who is
 * served, and what was delivered, which left the eight accounting connectors in
 * the catalog with nowhere to land: a QuickBooks or Sage Intacct export is
 * neither a gift nor a service, and forcing a general ledger row into `gift`
 * would have been the exact silent-mismapping this model exists to prevent.
 *
 * ── Why fund accounting needs its own two objects ────────────────────────────
 *
 * Nonprofit accounting is not commercial accounting with different labels. Two
 * properties make it structurally different, and both live here:
 *
 * `restriction` on an account. Under FASB ASU 2016-14 every net asset is either
 * with or without donor restriction, and that classification governs what an
 * organization is legally permitted to spend a dollar on. A commercial chart of
 * accounts has no such field. Dropping it would let Mind Light report a healthy
 * cash position that is mostly money the org cannot touch, which is the single
 * most consequential wrong number in the sector.
 *
 * `functional_class` on a ledger entry. The IRS Form 990 requires expenses split
 * into program, management and general, and fundraising, and every charity
 * rating that donors read is computed from that split. It is a property of the
 * ENTRY rather than the account, because the same electricity bill is program
 * expense for the part of the building running the pantry and management for the
 * part holding the finance office. Modelling it on the account instead is a
 * common and expensive mistake.
 *
 * Neither field is required, because plenty of exports do not carry them. When
 * one does not, the entry still lands and the profile's `knownGaps` says the
 * functional split is unavailable from that report, which is honest and useful.
 * Inventing a default would be neither.
 */

export const account: CanonicalObject = {
  name: 'account',
  describes: 'A line in the chart of accounts: a fund, a category, a bank account.',
  emittedBy: 'QuickBooks, Xero, Sage Intacct, NetSuite, Blackbaud Financial Edge',
  fields: [
    {
      name: 'name',
      type: 'string',
      tier: 'required',
      describes: 'Account name as the books show it.',
    },
    { name: 'number', type: 'string', tier: 'core', describes: 'Account code or number.' },
    {
      name: 'account_type',
      type: 'enum',
      tier: 'core',
      describes: 'Where it sits on the statements.',
      values: ['asset', 'liability', 'net_asset', 'revenue', 'expense'],
    },
    {
      name: 'restriction',
      type: 'enum',
      tier: 'core',
      describes:
        'Donor restriction class. Governs what the money may lawfully be spent on, and has no equivalent in commercial accounting.',
      values: ['unrestricted', 'temporarily_restricted', 'permanently_restricted'],
    },
    {
      name: 'fund',
      type: 'string',
      tier: 'core',
      describes: 'Fund or grant the account belongs to.',
    },
    {
      name: 'parent_account_id',
      type: 'id',
      tier: 'core',
      describes: 'Parent, for nested charts.',
      references: 'account',
    },
    { name: 'is_active', type: 'boolean', tier: 'core', describes: 'Still in use.' },
    { name: 'balance', type: 'money', tier: 'core', describes: 'Balance as of the export.' },
    { name: 'currency', type: 'string', tier: 'extended', describes: 'ISO 4217. Defaults to USD.' },
  ],
};

export const ledgerEntry: CanonicalObject = {
  name: 'ledger_entry',
  describes: 'One posting against one account: a deposit, a bill, a journal line.',
  emittedBy: 'QuickBooks, Xero, Sage Intacct, Bill, Expensify, Ramp, bank feeds',
  fields: [
    {
      name: 'posted_at',
      type: 'date',
      tier: 'required',
      describes: 'Date the entry hit the books.',
    },
    {
      name: 'amount',
      type: 'money',
      tier: 'required',
      describes: 'Signed amount. Negative is a credit or a refund.',
    },
    {
      name: 'account_id',
      type: 'id',
      tier: 'core',
      describes: 'Account posted against.',
      references: 'account',
    },
    {
      name: 'account_name',
      type: 'string',
      tier: 'core',
      describes: 'Account as named in the export, when no id is given.',
    },
    {
      name: 'entry_type',
      type: 'enum',
      tier: 'core',
      describes: 'What kind of posting this is.',
      values: ['deposit', 'expense', 'bill', 'invoice', 'payment', 'journal', 'transfer', 'refund'],
    },
    {
      name: 'functional_class',
      type: 'enum',
      tier: 'core',
      describes:
        'Form 990 functional expense split. A property of the entry, not the account: one utility bill can be part program and part management.',
      values: ['program', 'management_general', 'fundraising'],
    },
    {
      name: 'fund',
      type: 'string',
      tier: 'core',
      describes: 'Restricted fund or grant the entry is charged to.',
    },
    {
      name: 'program_name',
      type: 'string',
      tier: 'core',
      describes: 'Program the entry is attributed to.',
    },
    {
      name: 'counterparty_name',
      type: 'string',
      tier: 'core',
      describes: 'Vendor, payee, or payer.',
    },
    {
      name: 'organization_id',
      type: 'id',
      tier: 'core',
      describes: 'Counterparty as an org.',
      references: 'organization',
    },
    { name: 'memo', type: 'string', tier: 'core', describes: 'Description or memo line.' },
    {
      name: 'reference',
      type: 'string',
      tier: 'core',
      describes: 'Check number, invoice number, or document id.',
    },
    {
      name: 'reconciled',
      type: 'boolean',
      tier: 'extended',
      describes: 'Cleared against the bank statement.',
    },
    { name: 'currency', type: 'string', tier: 'extended', describes: 'ISO 4217. Defaults to USD.' },
  ],
};
