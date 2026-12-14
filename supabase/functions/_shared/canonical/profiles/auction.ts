import type { ConnectorProfile } from '../profile.ts';

/**
 * Auction and gala platforms.
 *
 * These five are the clearest evidence for the canonical model. Handbid,
 * OneCause, GiveSmart, Greater Giving and BetterWorld are five companies with
 * five schemas, and every one of them emits the same three nouns: a bidder
 * (person), a purchase (gift), and a lot (auction_lot). The profiles below are
 * different column names over identical structure.
 *
 * The field that matters most is `deductible_amount`. At an auction the donor
 * pays $500 for a dinner worth $200, and only $300 is deductible. Every one of
 * these platforms tracks that, most nonprofits get it wrong on receipts, and it
 * is the substantive reason to take auction data rather than just the total.
 */

export const HANDBID_ITEMS: ConnectorProfile = {
  connector: 'handbid',
  exportName: 'Item report',
  signature: ['Item Code', 'Item Name', 'Starting Bid'],
  objects: [
    {
      object: 'auction_lot',
      externalIdFrom: ['Item Code', 'Item ID'],
      fields: [
        { to: 'title', from: ['Item Name', 'Title'] },
        { to: 'lot_number', from: ['Item Code'] },
        {
          to: 'fair_market_value',
          from: ['Value', 'Fair Market Value', 'FMV'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'starting_bid', from: ['Starting Bid'], transforms: [{ kind: 'money' }] },
        {
          to: 'final_bid',
          from: ['Winning Bid', 'Sale Price', 'Current Bid'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'bid_count', from: ['Bids', 'Bid Count'], transforms: [{ kind: 'number' }] },
        {
          to: 'status',
          from: ['Status'],
          transforms: [
            {
              kind: 'enum',
              values: { sold: 'sold', open: 'active', closed: 'unsold', unsold: 'unsold' },
            },
          ],
        },
      ],
    },
  ],
  knownGaps: [
    'Individual bid history is not imported, only the winning bid and the number of bids.',
  ],
};

export const ONECAUSE_TRANSACTIONS: ConnectorProfile = {
  connector: 'onecause',
  exportName: 'Bidder transaction report',
  signature: ['Bidder Number', 'Transaction Type', 'Transaction Amount'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Bidder Number', 'Bidder ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'full_name', from: ['Bidder Name', 'Name'] },
        { to: 'email', from: ['Email', 'Email Address'] },
        { to: 'phone', from: ['Phone', 'Mobile'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
        { to: 'address_postal', from: ['Zip', 'Postal Code'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Transaction ID', 'Receipt Number'],
      fields: [
        { to: 'amount', from: ['Transaction Amount', 'Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Transaction Date', 'Date'], transforms: [{ kind: 'date' }] },
        {
          to: 'deductible_amount',
          from: ['Deductible Amount', 'Tax Deductible'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'payment_method', from: ['Payment Type', 'Payment Method'] },
        {
          to: 'kind',
          from: ['Transaction Type'],
          transforms: [
            {
              kind: 'enum',
              values: {
                'silent auction': 'auction_purchase',
                'live auction': 'auction_purchase',
                'fund a need': 'paddle_raise',
                'paddle raise': 'paddle_raise',
                ticket: 'ticket',
                registration: 'ticket',
                sponsorship: 'sponsorship',
                donation: 'donation',
              },
            },
          ],
          default: 'donation',
        },
      ],
    },
  ],
  knownGaps: [
    'Table and seating assignments are not imported.',
    'Auction lot detail lives in the separate item report; import that too to link purchases to items.',
  ],
};

export const GIVESMART_TRANSACTIONS: ConnectorProfile = {
  connector: 'givesmart',
  exportName: 'Transaction export',
  signature: ['Supporter', 'Item', 'Total Paid'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Supporter ID', 'Bidder #'],
      fields: [
        { to: 'full_name', from: ['Supporter', 'Supporter Name'] },
        {
          to: 'first_name',
          from: ['Supporter'],
          transforms: [{ kind: 'name_part', part: 'first' }],
        },
        { to: 'last_name', from: ['Supporter'], transforms: [{ kind: 'name_part', part: 'last' }] },
        { to: 'email', from: ['Email'] },
        { to: 'phone', from: ['Phone'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Transaction ID'],
      fields: [
        { to: 'amount', from: ['Total Paid', 'Amount'], transforms: [{ kind: 'money' }] },
        { to: 'received_at', from: ['Date', 'Payment Date'], transforms: [{ kind: 'date' }] },
        { to: 'payment_method', from: ['Payment Method', 'Type'] },
        { to: 'kind', from: [], default: 'auction_purchase' },
      ],
    },
  ],
  knownGaps: ['Item-level detail is only carried when the item report is imported alongside this.'],
};

export const PAYBEE_GALA_TRANSACTIONS: ConnectorProfile = {
  connector: 'paybee',
  exportName: 'Gala and auction transactions',
  signature: ['Donor First Name', 'Deductible Amount', 'Event Name'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Donor ID', 'Bidder ID', 'Email'],
      fields: [
        { to: 'first_name', from: ['Donor First Name', 'First Name'] },
        { to: 'last_name', from: ['Donor Last Name', 'Last Name'] },
        { to: 'email', from: ['Email', 'Donor Email'] },
        { to: 'phone', from: ['Phone', 'Mobile'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Transaction ID', 'Receipt Number'],
      fields: [
        {
          to: 'amount',
          from: ['Amount', 'Total Amount', 'Transaction Amount'],
          transforms: [{ kind: 'money' }],
        },
        {
          to: 'received_at',
          from: ['Donation Date', 'Transaction Date', 'Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'deductible_amount',
          from: ['Deductible Amount', 'Tax Deductible Amount'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'payment_method', from: ['Payment Method', 'Payment Type'] },
        {
          to: 'kind',
          from: ['Item Type', 'Donation Type', 'Category'],
          transforms: [
            {
              kind: 'enum',
              values: {
                'silent auction': 'auction_purchase',
                'live auction': 'auction_purchase',
                auction: 'auction_purchase',
                'paddle raise': 'paddle_raise',
                'fund a need': 'paddle_raise',
                ticket: 'ticket',
                gala: 'ticket',
                sponsorship: 'sponsorship',
                donation: 'donation',
              },
            },
          ],
          default: 'donation',
        },
      ],
    },
    { object: 'campaign', fields: [{ to: 'name', from: ['Event Name', 'Campaign'] }] },
  ],
  knownGaps: [
    'Processing fees and table seating assignments stay in raw_data until mapped.',
    'If a Paybee export omits Donor ID, deduplication matches on Email or normalized name.',
  ],
};

export const AUCTION_PROFILES: readonly ConnectorProfile[] = [
  HANDBID_ITEMS,
  ONECAUSE_TRANSACTIONS,
  GIVESMART_TRANSACTIONS,
  PAYBEE_GALA_TRANSACTIONS,
];
