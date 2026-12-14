import type { ConnectorProfile } from '../profile.ts';

/**
 * The ERP end of the books: Oracle NetSuite.
 *
 * Sibling of `books.ts`, kept separate because NetSuite is not a bookkeeping
 * product with different labels. It is a configurable ERP, and that difference
 * decides what a profile is allowed to claim about it. QuickBooks emits one
 * general ledger report with one column set. NetSuite emits whatever the org
 * built, so the honest unit here is a NAMED STANDARD REPORT rather than "a
 * NetSuite export", and the profile below says which one it read.
 *
 * ── Ledger data is not gift data ─────────────────────────────────────────────
 *
 * Everything in this file lands on `ledger_entry`. That is not a stylistic
 * preference. A NetSuite general ledger carries bank transfers, vendor bills,
 * payroll journals and depreciation, and filing any of those as a `gift` would
 * report them as donations. One import would inflate contributed revenue by the
 * whole expense side of the books, and nothing about the resulting number would
 * look wrong afterwards. The rule this family follows: money that MOVED lands on
 * `ledger_entry`; money that was GIVEN lands on `gift`, and only a report that
 * knows the difference may say which.
 *
 * ── What was relied on ───────────────────────────────────────────────────────
 *
 * Oracle's NetSuite Applications Suite help, Transaction Detail Report, which
 * publishes the report's columns as Type, Date, Document Number, Name, Memo,
 * Account, CLR, Split, QTY and Amount. The sibling Account Detail Report page
 * spells the same facts Account, Type, Date, Num, Name, Clr, Amount, Balance and
 * Split, which is why both spellings of the reference and cleared columns are
 * accepted below. Nothing here is taken from a saved search someone posted, and
 * no column is listed that Oracle does not name, with the two custom segments
 * called out where they appear.
 */

export const NETSUITE_TRANSACTION_DETAIL: ConnectorProfile = {
  connector: 'netsuite',
  exportName: 'Transaction detail report',
  // "Document Number" is the NetSuite-ism. QuickBooks calls the same fact Num,
  // Xero calls it Reference. Paired with Split and Memo it does not claim a
  // QuickBooks general ledger, whose signature needs Transaction Type.
  signature: ['Document Number', 'Split', 'Memo'],
  objects: [
    {
      object: 'ledger_entry',
      // Internal ID is NetSuite's own key and survives a re-export. Document
      // Number is the fallback and is NOT unique on its own: a bill and its
      // payment can share one.
      externalIdFrom: ['Internal ID', 'Document Number'],
      fields: [
        { to: 'posted_at', from: ['Date', 'Posting Date'], transforms: [{ kind: 'date' }] },
        { to: 'amount', from: ['Amount'], transforms: [{ kind: 'money' }] },
        { to: 'account_name', from: ['Account'] },
        // Name is whichever entity the line touches: vendor, customer or
        // employee. NetSuite does not say which in a separate column, so this
        // fills the counterparty and nothing infers an organization from it.
        { to: 'counterparty_name', from: ['Name'] },
        { to: 'memo', from: ['Memo', 'Description'] },
        { to: 'reference', from: ['Document Number', 'Num'] },
        // Both spellings, because the two standard reports differ by a letter.
        { to: 'reconciled', from: ['CLR', 'Clr'], transforms: [{ kind: 'boolean' }] },
        // Department is the only NetSuite segment with a stable meaning across
        // orgs. Class and Location are read by nobody here on purpose; see the
        // second gap.
        { to: 'program_name', from: ['Department'] },
        // Fund and Grant are CUSTOM segments, not standard NetSuite columns.
        // They are listed because a nonprofit NetSuite chart almost always adds
        // one of them, and an org that did not simply leaves this empty.
        { to: 'fund', from: ['Fund', 'Grant'] },
        {
          to: 'entry_type',
          from: ['Type', 'Transaction Type'],
          transforms: [
            {
              // NetSuite's own transaction record names. Sales orders and
              // purchase orders are absent because they do not post to the
              // general ledger and cannot appear in this report.
              kind: 'enum',
              values: {
                journal: 'journal',
                'journal entry': 'journal',
                bill: 'bill',
                'vendor bill': 'bill',
                'bill payment': 'payment',
                'vendor payment': 'payment',
                'customer payment': 'payment',
                payment: 'payment',
                invoice: 'invoice',
                deposit: 'deposit',
                'cash sale': 'deposit',
                check: 'expense',
                'expense report': 'expense',
                'credit memo': 'refund',
                'vendor credit': 'refund',
                'bill credit': 'refund',
                transfer: 'transfer',
                'funds transfer': 'transfer',
              },
            },
          ],
        },
      ],
    },
  ],
  knownGaps: [
    'THIS READS THE STANDARD TRANSACTION DETAIL REPORT, NOT A SAVED SEARCH. NetSuite saved searches carry whichever result columns the org picked, so a general ledger built as a saved search with different columns will not match this profile and falls through to header inference, which keeps every column but guesses the mapping.',
    'Class and Location are not read. They are NetSuite segments whose meaning is set per organization, and at different nonprofits the same Class column holds the program, the campus, or the funding source. Guessing one would put the wrong value in a functional expense report, so both ride along verbatim instead.',
    'NO FUNCTIONAL EXPENSE SPLIT IS IMPORTED. Nothing in this report states program against management and general against fundraising, so a Form 990 style functional statement cannot be built from this file alone.',
    'Donor restriction is not here either. In NetSuite it lives on the chart of accounts or on a custom segment, both of which are separate exports.',
    'Split names the OTHER account in the double entry, not this line, so it is used only to recognise the file and is never read as the account.',
    'The report states no currency column, so a multi subsidiary NetSuite exports foreign entries at their stated amount with no currency beside them. Entries then read as USD, which is wrong for a non US subsidiary.',
    'Quantity is carried on inventory and item lines and has no home on a ledger entry, so it is preserved verbatim.',
  ],
};

export const BOOKS_ERP_PROFILES: readonly ConnectorProfile[] = [NETSUITE_TRANSACTION_DETAIL];
