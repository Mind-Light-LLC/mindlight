import type { ConnectorProfile, Transform } from '../profile.ts';

/**
 * Payment rails and online giving platforms.
 *
 * Where `auction.ts` is about one number the sector gets wrong on receipts
 * (`deductible_amount`), this file is about three numbers it gets wrong on the
 * books. Every export below states the money three times:
 *
 *   gross   what the donor was charged
 *   fee     what the processor kept
 *   net     what reached the bank
 *
 * A nonprofit that imports the wrong one of the three does not find out. Take
 * gross and the books overstate cash; take net and every donor's giving history
 * is quietly short by 2.9% plus thirty cents, so their next ask is sized off a
 * number that was never true. So all three are mapped on every profile here,
 * and where a platform's three do not reconcile by subtraction the reason is
 * written into `knownGaps` rather than smoothed over. Two real cases:
 * Givebutter's `Payout` equals `Amount` when the donor covered the fee, and
 * PayPal writes `Fee` as a negative because it is a debit against the balance.
 *
 * ── The second thing this file is careful about: what the money was for ──────
 *
 * `gift.kind` drives revenue reporting, so a wrong default here is the same
 * class of silent error. These seven platforms fall into two groups and they
 * are not interchangeable:
 *
 *   Stripe and Square are payment rails. They record that money moved and never
 *   what it was for. A $40 Square charge is a gift, a t-shirt, or a raffle
 *   ticket with equal probability, and no column in the file distinguishes
 *   them. Both default to `other`, on purpose. Claiming every charge is a
 *   donation would produce a revenue number that looks right and is not.
 *
 *   Donorbox, Zeffy, Givebutter, Classy and PayPal know what they sold. Their
 *   profiles read it from the column that says so.
 *
 * ── Refunds ─────────────────────────────────────────────────────────────────
 *
 * A refund reaches these files two different ways and only one of them is safe
 * by default. Stripe, Square, PayPal and Classy write a separate reversing row
 * with a negative amount and a type that says `refund`; `parseMoney` already
 * reads `(45.00)` and `-45.00` as negative, and no `kind` table below maps a
 * reversal onto `donation`. Donorbox, Zeffy and Classy also leave the original
 * row in place with its positive amount and flip a status instead. That is the
 * dangerous shape, so Donorbox and Zeffy take `kind` from the status column,
 * and Classy, whose type column is the only one of the three that genuinely
 * separates a ticket from a gift, says plainly in `knownGaps` that the
 * status-flipped shape is the case it does not catch.
 *
 * ── How much of this is verified ────────────────────────────────────────────
 *
 * Stated per profile, because a column name is a claim like any other and these
 * were not all pinned to the same standard. Stripe, PayPal, Square and
 * Givebutter are taken from published column-by-column documentation. Classy,
 * Donorbox and Zeffy are reconstructed from partial sources (a vendor's API
 * field list, an import template, a reconciliation guide), and each names what
 * is unverified in its own `knownGaps`. None has been run against a real file
 * from a real org yet. A first live export is expected to correct header
 * wording, not the structure.
 *
 * ── Why the transform chains are named constants ────────────────────────────
 *
 * `auction.ts` writes `transforms: [{ kind: 'money' }]` inline and that reads
 * better one profile at a time. Seven profiles times a dozen money and date
 * columns pushed this file past the 400 line cap on repetition alone, and the
 * repetition carried no information: every one of them was the same chain. The
 * six below are declared once and referenced, which is also how the four `kind`
 * tables stay auditable, since a reversal mapped onto `donation` is now a thing
 * you can find by reading six lines instead of seven profiles.
 */

const MONEY: readonly Transform[] = [{ kind: 'money' }];
const DATE: readonly Transform[] = [{ kind: 'date' }];
const DAY_FIRST: readonly Transform[] = [{ kind: 'date', dayFirst: true }];
const BOOL: readonly Transform[] = [{ kind: 'boolean' }];
const FIRST: readonly Transform[] = [{ kind: 'name_part', part: 'first' }];
const LAST: readonly Transform[] = [{ kind: 'name_part', part: 'last' }];

/**
 * One status vocabulary, shared by Donorbox, Zeffy and Givebutter.
 *
 * All three write a reversal by leaving the original row alone and flipping a
 * status, so for those three the status column is the only thing standing
 * between a refund and the revenue total. Held in one place because three
 * copies is three chances for the next person to add a status and map it to
 * `donation` in only two of them.
 */
const STATUS_KIND: Record<string, string> = {
  paid: 'donation',
  succeeded: 'donation',
  completed: 'donation',
  authorized: 'donation',
  refunded: 'other',
  'partially refunded': 'other',
  failed: 'other',
  pending: 'other',
  canceled: 'other',
  cancelled: 'other',
};

/** PayPal says what it sold in `Type`, including whether it was a donation. */
const PAYPAL_TYPE_KIND: Record<string, string> = {
  'donation payment': 'donation',
  'paypal giving fund donation': 'donation',
  'subscription payment': 'donation',
  'recurring payment': 'donation',
  'general payment': 'other',
  'website payment': 'other',
  'express checkout payment': 'other',
  refund: 'other',
  'payment refund': 'other',
  'general withdrawal': 'other',
};

/** Classy is the one platform here that separates a ticket from a gift. */
const CLASSY_TYPE_KIND: Record<string, string> = {
  donation: 'donation',
  'offline donation': 'donation',
  'recurring donation': 'donation',
  'fundraising page': 'donation',
  ticket: 'ticket',
  'ticket purchase': 'ticket',
  registration: 'ticket',
  sponsorship: 'sponsorship',
  refund: 'other',
  chargeback: 'other',
};

/** Every platform spells the yearly interval differently. */
const FREQUENCY: Record<string, string> = {
  weekly: 'weekly',
  biweekly: 'biweekly',
  monthly: 'monthly',
  quarterly: 'quarterly',
  yearly: 'annually',
  annual: 'annually',
  annually: 'annually',
};

const KIND_FROM_STATUS: readonly Transform[] = [{ kind: 'enum', values: STATUS_KIND }];
const KIND_FROM_PAYPAL: readonly Transform[] = [{ kind: 'enum', values: PAYPAL_TYPE_KIND }];
const KIND_FROM_CLASSY: readonly Transform[] = [{ kind: 'enum', values: CLASSY_TYPE_KIND }];
const FREQUENCY_ENUM: readonly Transform[] = [{ kind: 'enum', values: FREQUENCY }];

/** PayPal has shipped this header with and without "County" in the middle. */
const PAYPAL_STATE = [
  'State / Province / Region / Territory / Prefecture / Republic',
  'State/Province/Region/County/Territory/Prefecture/Republic',
];

/* ── Payment rails: they know the money, never the purpose ──────────────── */

export const STRIPE_BALANCE: ConnectorProfile = {
  connector: 'stripe',
  exportName: 'Itemized balance change from activity',
  signature: ['balance_transaction_id', 'reporting_category', 'gross', 'net'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['customer_id'],
      fields: [
        { to: 'email', from: ['customer_email'] },
        { to: 'full_name', from: ['customer_name'] },
        { to: 'first_name', from: ['customer_name'], transforms: FIRST },
        { to: 'last_name', from: ['customer_name'], transforms: LAST },
        { to: 'address_city', from: ['customer_address_city', 'card_address_city'] },
        { to: 'address_postal', from: ['customer_address_postal_code'] },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['balance_transaction_id'],
      fields: [
        { to: 'amount', from: ['gross'], transforms: MONEY },
        { to: 'received_at', from: ['created_utc', 'created'], transforms: DATE },
        { to: 'currency', from: ['currency'] },
        { to: 'fee_amount', from: ['fee'], transforms: MONEY },
        { to: 'net_amount', from: ['net'], transforms: MONEY },
        { to: 'payment_method', from: ['payment_method_type', 'card_brand'] },
        // Names the series without claiming to know its schedule, which this
        // report does not carry. See the gap below.
        { to: 'recurring_gift_id', from: ['subscription_id'] },
        // Deliberately a constant, not a mapping. `reporting_category` says
        // `charge`, `refund`, `payout`, `fee`; it never says `donation`.
        { to: 'kind', from: [], default: 'other' },
      ],
    },
  ],
  knownGaps: [
    'Stripe records payments, not purposes. Every row lands as kind "other" because nothing in the file separates a gift from a ticket, a membership or a shop sale. Re-classify after import, or import the giving platform that sits in front of Stripe instead.',
    'Refunds, disputes, payouts and fees are their own rows. A refund keeps its negative gross so it reduces the total rather than reading as revenue, but nothing links it back to the charge it reverses, and a row with no customer on it still produces an empty person. Filter the report to reporting_category "charge" before importing.',
    'subscription_id names the recurring series an instalment belongs to. The billing interval is not in this report, so no recurring plan is created from it.',
    'The default column set for this report is nine columns and carries no customer detail at all. Add customer_email, customer_name, customer_address_city and customer_address_postal_code in the report builder, or every person this import produces will be empty. Street and state are not imported even when present, because they are the part of the row a payment rail is least likely to have and most likely to have stale.',
    'created_utc carries no timezone marker, so it is read in the zone of the importing machine. A payment near midnight can land on the neighbouring day.',
  ],
};

export const SQUARE_TRANSACTIONS: ConnectorProfile = {
  connector: 'square',
  exportName: 'Transactions CSV',
  signature: ['Total Collected', 'Net Total', 'Event Type'],
  objects: [
    {
      // Gifts only, on purpose. See the second gap: building a person per row
      // from this file produces one empty record per transaction.
      object: 'gift',
      externalIdFrom: ['Transaction ID', 'Payment ID'],
      fields: [
        { to: 'amount', from: ['Total Collected', 'Gross Sales'], transforms: MONEY },
        { to: 'received_at', from: ['Date'], transforms: DATE },
        { to: 'fee_amount', from: ['Fees'], transforms: MONEY },
        { to: 'net_amount', from: ['Net Total'], transforms: MONEY },
        { to: 'payment_method', from: ['Card Brand', 'Other Tender Type'] },
        { to: 'kind', from: [], default: 'other' },
      ],
    },
  ],
  knownGaps: [
    'Square is a point of sale: it records that money was taken, never what it was for. Every row lands as kind "other", and Event Type and Description ride along in the residue so a person can re-classify.',
    'No people are built from this file. It carries no donor email, and Customer Name is filled only when the sale was attached to a Square customer record, which most in-person gifts are not. Import the Square customer directory separately if you need names.',
    'Fees is carried through with the sign Square itself wrote, and there is no currency column at all. Reconcile one row against Total Collected and Net Total before trusting fee totals, and set the currency yourself; nothing is assumed from the file.',
    'What was actually sold lives in the separate items CSV. A transaction here is one total.',
  ],
};

export const PAYPAL_ACTIVITY: ConnectorProfile = {
  connector: 'paypal',
  exportName: 'Activity download',
  signature: ['Gross', 'Fee', 'Net', 'Balance Impact'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['From Email Address'],
      fields: [
        { to: 'full_name', from: ['Name'] },
        { to: 'first_name', from: ['Name'], transforms: FIRST },
        { to: 'last_name', from: ['Name'], transforms: LAST },
        { to: 'email', from: ['From Email Address'] },
        { to: 'phone', from: ['Contact Phone Number'] },
        { to: 'address_line1', from: ['Address Line 1'] },
        { to: 'address_city', from: ['Town/City'] },
        { to: 'address_state', from: PAYPAL_STATE },
        { to: 'address_postal', from: ['Zip/Postal Code'] },
        { to: 'address_country', from: ['Country Code'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Transaction ID'],
      fields: [
        { to: 'amount', from: ['Gross'], transforms: MONEY },
        { to: 'received_at', from: ['Date'], transforms: DATE },
        { to: 'currency', from: ['Currency'] },
        { to: 'fee_amount', from: ['Fee'], transforms: MONEY },
        { to: 'net_amount', from: ['Net'], transforms: MONEY },
        { to: 'payment_method', from: ['Payment Source', 'Card Type'] },
        { to: 'kind', from: ['Type'], transforms: KIND_FROM_PAYPAL, default: 'other' },
      ],
    },
  ],
  knownGaps: [
    'PayPal writes Fee as a negative number because it is a debit against the balance, and this profile carries that sign through unchanged. For a PayPal row the identity that holds is gross plus fee equals net, not gross minus fee equals net. Check the sign before summing fees across connectors.',
    'The Date column is MM/DD/YYYY on US accounts and DD/MM/YYYY elsewhere, and this profile reads it US-first. On a non-US file, confirm against a row whose day is above 12 before trusting the dates.',
    'This file is everything that touched the balance, not just gifts. Withdrawals, currency conversions and holds arrive as rows and build a person from whoever was on the other side; filter to Balance Impact "Credit" before importing. A subscription payment is read as a donation, which it usually is, but it can equally be membership dues.',
    'PayPal has more values in Type than the ten this profile names, and an unnamed one is carried through verbatim rather than forced into a category. A kind that is not one of the model values is a row nobody classified, not a row that was lost.',
    'Reference Txn ID links a refund to its original payment and a subscription payment to its billing agreement. Neither link is modelled, so it rides along in the residue and no recurring plan is created.',
  ],
};

/* ── Giving platforms: they know the purpose too ────────────────────────── */

export const DONORBOX_DONATIONS: ConnectorProfile = {
  connector: 'donorbox',
  exportName: 'Donations export',
  signature: ['Donation Date', 'Donation Type', 'Processing Fee'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Donor ID', 'Supporter ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Donor Name', 'Name'] },
        { to: 'email', from: ['Email'] },
        { to: 'phone', from: ['Phone'] },
        { to: 'address_line1', from: ['Address', 'Address Line 1'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        { to: 'address_postal', from: ['Zip Code', 'Zip'] },
        { to: 'consent_email', from: ['Join Mailing List'], transforms: BOOL },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Donation ID'],
      fields: [
        { to: 'amount', from: ['Amount'], transforms: MONEY },
        { to: 'received_at', from: ['Donation Date'], transforms: DATE },
        { to: 'currency', from: ['Currency'] },
        { to: 'fee_amount', from: ['Processing Fee'], transforms: MONEY },
        { to: 'net_amount', from: ['Net Amount', 'Payout Amount'], transforms: MONEY },
        // Donorbox calls the payment instrument "Donation Type". It is not the
        // one-time versus recurring split, which lives in "Recurring".
        { to: 'payment_method', from: ['Donation Type', 'Payment Method'] },
        { to: 'fund', from: ['Designation'] },
        { to: 'appeal', from: ['Campaign Name', 'Campaign'] },
        { to: 'is_anonymous', from: ['Anonymous'], transforms: BOOL },
        // Status, because a refunded Donorbox donation keeps its positive
        // Amount and the status is the only column that says otherwise.
        { to: 'kind', from: ['Status'], transforms: KIND_FROM_STATUS, default: 'donation' },
      ],
    },
  ],
  knownGaps: [
    'A refunded donation keeps its positive Amount and only Status says otherwise, so kind is taken from Status: a refunded, failed or pending row lands as "other" and never as revenue. Amount Refunded rides along in the residue.',
    'Donorbox states gross and the processing fee but not a net. A net is carried only if your export includes a net or payout column; it is never derived, because a derived number that was not in the file is indistinguishable from one that was.',
    'The donations export marks a gift as recurring but carries neither the plan id nor the interval. Import the Plans export alongside it to get the series itself.',
    'Column headers here are reconstructed from the published Donorbox API field names, because the CSV header list itself is not published. Header wording is the likeliest thing a first real export corrects.',
  ],
};

export const ZEFFY_PAYMENTS: ConnectorProfile = {
  connector: 'zeffy',
  exportName: 'Payments export',
  signature: ['Eligible amount', 'Payment method', 'Payout date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Contact ID', 'Donor ID', 'Email'],
      fields: [
        { to: 'first_name', from: ['First name'] },
        { to: 'last_name', from: ['Last name'] },
        { to: 'email', from: ['Email'] },
        { to: 'phone', from: ['Phone'] },
        { to: 'address_line1', from: ['Address'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['Region', 'Province', 'State'] },
        { to: 'address_postal', from: ['Postal code', 'Zip code'] },
        { to: 'address_country', from: ['Country'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Payment ID', 'Receipt number'],
      fields: [
        { to: 'amount', from: ['Amount', 'Total amount'], transforms: MONEY },
        // Zeffy is Canadian and writes dates day-first, which its own import
        // template states as dd/MM/yyyy. Read US-first this silently moves
        // every payment dated on or before the 12th of a month.
        { to: 'received_at', from: ['Date', 'Payment date'], transforms: DAY_FIRST },
        { to: 'currency', from: ['Currency'] },
        // The tax-receiptable half, and the reason Zeffy gives it a column of
        // its own: a $150 ticket with a $50 meal is $100 eligible.
        { to: 'deductible_amount', from: ['Eligible amount'], transforms: MONEY },
        // Zeffy charges the organization nothing. Absent a fee column that is
        // a zero, not an unknown, so it is stated rather than left empty.
        { to: 'fee_amount', from: ['Fee', 'Zeffy fee'], transforms: MONEY, default: 0 },
        { to: 'net_amount', from: ['Net amount', 'Payout amount'], transforms: MONEY },
        { to: 'payment_method', from: ['Payment method'] },
        { to: 'appeal', from: ['Form title', 'Campaign title'] },
        // Status, not Type. Zeffy's Type column has no refund value at all, so
        // it cannot keep a reversed payment out of revenue and Status can.
        {
          to: 'kind',
          from: ['Payment status', 'Status'],
          transforms: KIND_FROM_STATUS,
          default: 'donation',
        },
      ],
    },
  ],
  knownGaps: [
    'Ticket and membership payments read as "donation", because kind is taken from Payment status and that is what keeps a reversed payment out of revenue. Type and Form title ride along in the residue; split them after import if you report ticket revenue separately.',
    'Zeffy takes no platform or processing fee from the organization, so fee_amount is zero unless your export carries a fee column. The voluntary contribution a donor makes to Zeffy is not withheld from the gift and is not mapped as one.',
    'No net is assumed. With a zero fee the net equals the amount received, but that is arithmetic rather than something the file said. Recurring payments arrive as ordinary rows with no plan id or interval, so no series is created either.',
    'This is the least verified profile in this file. Zeffy publishes no column list; these headers come from its import template and from column names quoted in its own reconciliation guidance. Expect to correct wording after a first real export.',
  ],
};

export const GIVEBUTTER_TRANSACTIONS: ConnectorProfile = {
  connector: 'givebutter-crm',
  exportName: 'Transaction export',
  signature: ['Fee Covered', 'Donated', 'Payout'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Contact ID', 'Supporter ID', 'Email'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Full Name', 'Supporter Name', 'Name'] },
        { to: 'email', from: ['Email', 'Primary Email'] },
        { to: 'phone', from: ['Phone', 'Primary Phone'] },
        { to: 'household_id', from: ['Household ID'] },
        { to: 'address_line1', from: ['Address Line 1', 'Address 1', 'Address'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        { to: 'address_postal', from: ['Zipcode', 'Zip', 'Postal Code'] },
        { to: 'address_country', from: ['Country'] },
        { to: 'tags', from: ['Tags'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Reference #', 'Transaction ID', 'Number'],
      fields: [
        { to: 'amount', from: ['Amount'], transforms: MONEY },
        {
          to: 'received_at',
          from: ['Transaction date UTC', 'Transaction Date (UTC)', 'Transaction Date'],
          transforms: DATE,
        },
        { to: 'currency', from: ['Currency'] },
        {
          to: 'deductible_amount',
          from: ['Deductible Amount', 'Deductible', 'Tax Deductible Amount'],
          transforms: MONEY,
        },
        { to: 'fee_amount', from: ['Fee', 'Processing Fee'], transforms: MONEY },
        // Payout, not Amount minus Fee. When the donor covered the fee the two
        // are different numbers and Payout is the one that reached the bank.
        { to: 'net_amount', from: ['Payout', 'Net Amount', 'Donated'], transforms: MONEY },
        { to: 'payment_method', from: ['Method', 'Method Type', 'Payment Method'] },
        { to: 'fund', from: ['Fund', 'Fund Name', 'Fund Code'] },
        { to: 'campaign_id', from: ['Campaign Code', 'Campaign ID'] },
        {
          to: 'appeal',
          from: ['Campaign Title', 'Campaign Name', 'Campaign', 'Giving Space'],
        },
        { to: 'is_anonymous', from: ['Anonymous Hide Name', 'Anonymous'], transforms: BOOL },
        { to: 'recurring_gift_id', from: ['Recurring Plan ID', 'Plan ID'] },
        { to: 'kind', from: ['Status'], transforms: KIND_FROM_STATUS, default: 'donation' },
      ],
    },
    {
      // The one export in this file that names the series on the instalment
      // row: plan id and interval both sit on the transaction.
      object: 'recurring_gift',
      externalIdFrom: ['Recurring Plan ID', 'Plan ID'],
      fields: [
        { to: 'amount', from: ['Amount'], transforms: MONEY },
        { to: 'frequency', from: ['Frequency'], transforms: FREQUENCY_ENUM },
      ],
    },
  ],
  knownGaps: [
    'When a donor covers the fee, Payout equals Amount and the fee is charged on top. Amount minus fee_amount therefore does not equal net_amount on those rows, and it is not meant to. Fee Covered rides along in the residue so the difference stays checkable.',
    'A one-time transaction is reported as a rejected recurring plan naming the empty frequency, which is the plan being explicit rather than an error. This assumes Frequency is blank on one-time rows, which is how Givebutter documents the recurring columns; if a real export writes "one-time" there instead, every gift will mint a plan and this mapping needs narrowing.',
    'Plan status, start date and end date live in the separate recurring plans export. Import it alongside this to know whether a series is still running.',
    'Ticket and item purchases are not separated from gifts. Kind is read from Status, so everything that succeeded reads as a donation.',
  ],
};

export const GIVEBUTTER_CONTACTS: ConnectorProfile = {
  connector: 'givebutter-crm',
  exportName: 'Contacts export',
  signature: ['Contact ID', 'Primary Email', 'Total Contributions'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Contact ID', 'Supporter ID', 'Primary Email', 'Email'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Full Name', 'Supporter Name', 'Name'] },
        { to: 'email', from: ['Primary Email', 'Email'] },
        { to: 'phone', from: ['Primary Phone', 'Phone'] },
        { to: 'household_id', from: ['Household ID'] },
        { to: 'address_line1', from: ['Address Line 1', 'Address 1', 'Address'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        { to: 'address_postal', from: ['Zipcode', 'Zip', 'Postal Code'] },
        { to: 'address_country', from: ['Country'] },
        {
          to: 'consent_email',
          from: ['Engage Email Subscribed', 'Email Subscribed'],
          transforms: BOOL,
        },
        { to: 'tags', from: ['Tags'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
  ],
  knownGaps: [
    'Total Contributions and Hard Credits on the contacts export are summary rollups rather than individual transactions, so they stay in unmapped residue instead of minting synthetic gift rows. Import the Transaction export alongside Contacts for itemized gift history.',
    'Additional emails and secondary phone numbers ride along in unmapped residue so primary contact identity remains unambiguous.',
  ],
};

export const GIVEBUTTER_CAMPAIGNS: ConnectorProfile = {
  connector: 'givebutter-crm',
  exportName: 'Campaigns export',
  signature: ['Campaign Code', 'Campaign Title', 'Goal'],
  objects: [
    {
      object: 'campaign',
      externalIdFrom: ['Campaign ID', 'Campaign Code'],
      fields: [
        { to: 'name', from: ['Campaign Title', 'Campaign Name', 'Title', 'Name'] },
        { to: 'goal_amount', from: ['Goal', 'Goal Amount'], transforms: MONEY },
        {
          to: 'raised_amount',
          from: ['Raised', 'Amount Raised', 'Total Raised'],
          transforms: MONEY,
        },
        { to: 'started_at', from: ['Start Date', 'Created At'], transforms: DATE },
        { to: 'ended_at', from: ['End Date'], transforms: DATE },
        { to: 'fund', from: ['Fund', 'Fund Name', 'Fund Code'] },
      ],
    },
  ],
  knownGaps: [
    'Raised is Givebutter campaign progress at export time and does not carry individual donor transactions. Pair this export with the Transaction export or API key sync for gift-level attribution.',
  ],
};

export const GIVEBUTTER_PROFILES: readonly ConnectorProfile[] = [
  GIVEBUTTER_TRANSACTIONS,
  GIVEBUTTER_CONTACTS,
  GIVEBUTTER_CAMPAIGNS,
];

export const CLASSY_TRANSACTIONS: ConnectorProfile = {
  connector: 'classy',
  exportName: 'Campaign transactions export',
  signature: ['Net Transaction Amount', 'Donation Net Amount', 'Overhead Net Amount'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Member ID', 'Supporter ID'],
      fields: [
        { to: 'first_name', from: ['Billing First Name', 'First Name'] },
        { to: 'last_name', from: ['Billing Last Name', 'Last Name'] },
        { to: 'email', from: ['Member Email Address', 'Email'] },
        { to: 'address_line1', from: ['Billing Address 1', 'Billing Address'] },
        { to: 'address_city', from: ['Billing City'] },
        { to: 'address_state', from: ['Billing State'] },
        { to: 'address_postal', from: ['Billing Postal Code'] },
        { to: 'address_country', from: ['Billing Country'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'campaign',
      externalIdFrom: ['Campaign ID'],
      fields: [
        { to: 'name', from: ['Campaign Name', 'Campaign'] },
        { to: 'fund', from: ['Designation', 'Designation Name'] },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Transaction ID', 'Charge ID'],
      fields: [
        { to: 'amount', from: ['Gross Transaction Amount'], transforms: MONEY },
        { to: 'received_at', from: ['Purchased At', 'Transaction Date'], transforms: DATE },
        { to: 'currency', from: ['Currency Code', 'Currency'] },
        // Classy splits a ticketed transaction into the deductible half and
        // the fair market value of what the buyer received. The first half is
        // the receipt number; the second has nowhere to live yet.
        { to: 'deductible_amount', from: ['Donation Gross Amount'], transforms: MONEY },
        { to: 'fee_amount', from: ['Total Fees', 'Processing Fee'], transforms: MONEY },
        { to: 'net_amount', from: ['Net Transaction Amount'], transforms: MONEY },
        { to: 'payment_method', from: ['Payment Method', 'Card Type'] },
        { to: 'fund', from: ['Designation', 'Designation Name'] },
        { to: 'appeal', from: ['Fundraising Page', 'Fundraising Page Title'] },
        { to: 'is_anonymous', from: ['Is Anonymous', 'Anonymous'], transforms: BOOL },
        { to: 'recurring_gift_id', from: ['Recurring Donation Plan ID'] },
        // Type, not status: Classy genuinely distinguishes a ticket from a
        // gift, and it writes a reversal as its own row typed "Refund".
        {
          to: 'kind',
          from: ['Transaction Type', 'Type'],
          transforms: KIND_FROM_CLASSY,
          default: 'donation',
        },
      ],
    },
  ],
  knownGaps: [
    'Classy writes a reversal as its own row typed "Refund", which lands as kind "other". It also marks the original row refunded via Status and a refunded amount, and that shape is NOT caught: such a row keeps its positive gross and reads as revenue until it is reconciled. Both columns ride along in the residue.',
    'Overhead Net Amount is the fair market value of what a ticket buyer received. The model holds fair market value on an auction lot, not on a gift, so it is preserved verbatim rather than mapped.',
    'If your export splits the platform fee and the processor fee into separate columns, only the first one matched becomes fee_amount and the other is preserved verbatim. Check which one you got before reporting fee totals.',
    'Frequency reads "one-time" on non-recurring rows, so no recurring plan is minted from a transaction. Recurring Donation Plan ID links the instalment to its plan, and the schedule and status live in the report for the plan itself.',
    'Header wording here is reconstructed from the field notes of a data-integration vendor rather than a published column list, so the money column names are the surest part and the billing and page columns the least.',
  ],
};

export const GIVING_PROFILES: readonly ConnectorProfile[] = [
  STRIPE_BALANCE,
  SQUARE_TRANSACTIONS,
  PAYPAL_ACTIVITY,
  DONORBOX_DONATIONS,
  ZEFFY_PAYMENTS,
  GIVEBUTTER_TRANSACTIONS,
  CLASSY_TRANSACTIONS,
];
