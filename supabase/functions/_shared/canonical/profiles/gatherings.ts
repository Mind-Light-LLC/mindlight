import type { ConnectorProfile, FieldMapping, Transform } from '../profile.ts';

/**
 * Volunteers, tickets, and the gatherings people show up to.
 *
 * Two families that look unrelated on a vendor list and are the same two
 * questions in the canonical model: who came, and what did it raise. Galaxy
 * Digital, SignUpGenius, POINT and Better Impact answer the first as
 * `volunteer_shift`. Eventbrite, Greater Giving and BetterWorld answer both at
 * once, because a ticket is a person arriving AND money landing.
 *
 * ── Why a ticket row emits two objects ──────────────────────────────────────
 *
 * Every ticketing export in this sector carries one row per buyer with an
 * amount on it, and every nonprofit that runs a gala then reconciles that file
 * against their CRM by hand, because the ticket platform knows who is coming
 * and the CRM knows who gave. It is one row and two facts. A profile emitting
 * only `registration` leaves the revenue behind; one emitting only `gift`
 * leaves the guest list behind. So the ticketing profiles below emit both from
 * the same row, and `registration.amount_paid` and `gift.amount` read the same
 * column deliberately rather than by accident.
 *
 * ── Hours are read, never derived ───────────────────────────────────────────
 *
 * `applyTransforms` maps one cell to one value. Nothing in the intake sums,
 * subtracts or joins columns, so an export carrying a start time and an end
 * time and no hours column cannot produce a shift at all: `hours` is required.
 * SignUpGenius is exactly that export. Its profile maps what the file carries
 * and states the gap in `knownGaps`, rather than landing shifts of zero hours,
 * which is the worse outcome by far. A volunteer report that reads as complete
 * and totals nothing is not caught by anyone looking at it afterwards.
 *
 * ── Every shift here maps person_id, on purpose ─────────────────────────────
 *
 * `volunteer_shift` requires `person_id`, `started_at` AND `hours` (see
 * `schema/delivery.ts`). Each profile below fills `person_id` from the same
 * column its `person` object uses as an external id, so the shift and the
 * volunteer resolve to each other. Worth stating because it is easy to miss:
 * `planIntake` on a shift mapping without `person_id` returns
 * `usable: false, missingRequired: ['person_id']`, which is no shifts at all
 * rather than shifts missing a name.
 *
 * ── What is shared below, and why ───────────────────────────────────────────
 *
 * The consts before the profiles are not deduplication for its own sake. Each
 * one is a place where several vendors spell the same sector fact differently,
 * which is the exact knowledge this model exists to hold. A per-vendor copy
 * would be four chances to fix a word in three of them.
 *
 * Written from the documented shape of each export, like `services.ts`. Until
 * a real file from a real org runs through one, its column list is a claim, and
 * a first live run is expected to add aliases rather than change the structure.
 */

const DATE: Transform = { kind: 'date' };
const MONEY: Transform = { kind: 'money' };
const NUMBER: Transform = { kind: 'number' };
const FIRST: Transform = { kind: 'name_part', part: 'first' };
const LAST: Transform = { kind: 'name_part', part: 'last' };

/** Lot state. "No sale" is Greater Giving for an item that went unsold. */
const LOT_STATUS: Transform = {
  kind: 'enum',
  values: {
    sold: 'sold',
    'no sale': 'unsold',
    unsold: 'unsold',
    open: 'active',
    active: 'active',
    withdrawn: 'withdrawn',
    pulled: 'withdrawn',
  },
};

/**
 * What BetterWorld sold. A raffle entry maps to `other` rather than `donation`
 * on purpose: it is not deductible, and the model has no raffle kind, so the
 * generic bucket is the only honest place for it.
 */
const BW_KIND: Transform = {
  kind: 'enum',
  values: {
    auction: 'auction_purchase',
    'silent auction': 'auction_purchase',
    'live auction': 'auction_purchase',
    'buy it now': 'auction_purchase',
    raffle: 'other',
    ticket: 'ticket',
    ticketing: 'ticket',
    donation: 'donation',
    sponsorship: 'sponsorship',
    'fund a need': 'paddle_raise',
  },
};

/**
 * Shift attendance, across four platforms that each invented their own word.
 * "Approved" (Galaxy Digital) and "Verified" (Better Impact) both mean the org
 * agreed the hours happened, which is what `served` records. Defaults to
 * served: an export with no status column is a record of time already given.
 */
const SHIFT_STATUS: FieldMapping = {
  to: 'status',
  from: ['Hour Status', 'Approval Status', 'Attendance', 'Status'],
  transforms: [
    {
      kind: 'enum',
      values: {
        approved: 'served',
        verified: 'served',
        served: 'served',
        attended: 'served',
        completed: 'served',
        pending: 'scheduled',
        scheduled: 'scheduled',
        'no show': 'no_show',
        absent: 'no_show',
        denied: 'cancelled',
        cancelled: 'cancelled',
        canceled: 'cancelled',
      },
    },
  ],
  default: 'served',
};

/**
 * Attendance on a ticket. `yes` and `no` are here because a check-in column is
 * a boolean and it is the last fallback: a scanned guest attended, an unscanned
 * one is still only registered rather than a no-show, because most orgs stop
 * scanning halfway through the night.
 */
const TICKET_STATUS: FieldMapping = {
  to: 'status',
  from: ['Attendee Status', 'Attendance', 'Registration Status', 'Checked In'],
  transforms: [
    {
      kind: 'enum',
      values: {
        'checked in': 'attended',
        attended: 'attended',
        yes: 'attended',
        attending: 'registered',
        registered: 'registered',
        no: 'registered',
        'not attending': 'cancelled',
        cancelled: 'cancelled',
        canceled: 'cancelled',
        refunded: 'cancelled',
        'no show': 'no_show',
        waitlisted: 'waitlisted',
      },
    },
  ],
  default: 'registered',
};

/**
 * A person on a guest list. Eventbrite and Greater Giving disagree on the
 * header names and on nothing else, so both spellings live in one list rather
 * than in two copies that drift.
 */
const TICKET_BUYER: readonly FieldMapping[] = [
  { to: 'full_name', from: ['Guest Name', 'Attendee Name'] },
  { to: 'first_name', from: ['First Name'] },
  { to: 'last_name', from: ['Last Name'] },
  { to: 'email', from: ['Email', 'Email Address'] },
  { to: 'phone', from: ['Cell Phone', 'Phone', 'Mobile'] },
  { to: 'address_city', from: ['Home City', 'City'] },
  { to: 'address_state', from: ['Home State', 'State'] },
  { to: 'address_postal', from: ['Home Zip', 'Zip', 'Postal Code'] },
  { to: 'roles', from: [], default: 'attendee' },
];

/**
 * A volunteer, as three of the four platforms below export one. POINT is not on
 * this list because it exports a single combined name column and needs the
 * split, which is a different mapping rather than a different spelling.
 */
const VOLUNTEER_PERSON: readonly FieldMapping[] = [
  { to: 'first_name', from: ['First Name'] },
  { to: 'last_name', from: ['Last Name'] },
  { to: 'email', from: ['Email', 'Email Address'] },
  { to: 'phone', from: ['Phone', 'Phone Number', 'Mobile Phone', 'Home Phone'] },
  { to: 'roles', from: [], default: 'volunteer' },
];

/* ── Volunteer platforms ─────────────────────────────────────────────────── */

export const GALAXYDIGITAL_HOURS: ConnectorProfile = {
  connector: 'galaxydigital',
  exportName: 'Hours report',
  signature: ['Need Title', 'Hour Date', 'Hours'],
  objects: [
    { object: 'person', externalIdFrom: ['User ID', 'Username'], fields: VOLUNTEER_PERSON },
    {
      object: 'volunteer_shift',
      externalIdFrom: ['Hour ID', 'Hours ID', 'Response ID'],
      fields: [
        { to: 'person_id', from: ['User ID', 'Username'] },
        { to: 'started_at', from: ['Hour Date', 'Date Served'], transforms: [DATE] },
        { to: 'hours', from: ['Hours', 'Hours Served'], transforms: [NUMBER] },
        { to: 'role', from: ['Need Title', 'Need', 'Position'] },
        { to: 'program_name', from: ['Agency Name', 'Agency', 'Program'] },
        SHIFT_STATUS,
      ],
    },
  ],
  knownGaps: [
    'Hours land exactly as Get Connected recorded them. Pending and denied entries import carrying their own status rather than being filtered out, so filter on status before totalling a year.',
    'Qualifications, background check state, and team assignments are not imported.',
    'Galaxy Digital tracks the agency a volunteer served through. That lands as the program name, which is right for a single org and wrong for a volunteer centre placing people at many.',
  ],
};

export const SIGNUPGENIUS_SIGNUPS: ConnectorProfile = {
  connector: 'signupgenius',
  exportName: 'Sign-up report',
  signature: ['Sign Up Title', 'Slot', 'Start Time'],
  objects: [
    { object: 'person', externalIdFrom: ['Email', 'Email Address'], fields: VOLUNTEER_PERSON },
    {
      object: 'volunteer_shift',
      externalIdFrom: ['Sign Up ID', 'Slot ID'],
      fields: [
        { to: 'person_id', from: ['Email', 'Email Address'] },
        { to: 'started_at', from: ['Date', 'Slot Date', 'Start Time'], transforms: [DATE] },
        { to: 'ended_at', from: ['End Time'], transforms: [DATE] },
        { to: 'hours', from: ['Hours', 'Duration'], transforms: [NUMBER] },
        { to: 'role', from: ['Slot', 'Slot Item', 'Item'] },
        { to: 'program_name', from: ['Sign Up Title', 'Sign Up'] },
      ],
    },
  ],
  knownGaps: [
    'SignUpGenius exports a start time and an end time, not hours. The intake maps cells and never computes, so no shift can be built from those two alone: add an Hours question to the sign-up, or this file imports the volunteers without their time.',
    'The date and the time of day are separate columns and are not joined, so a shift that does land carries the day rather than the hour.',
    'Item sign-ups, who is bringing what, are kept verbatim in the residue and do not become shifts.',
  ],
};

export const POINT_HOURS: ConnectorProfile = {
  connector: 'pointapp',
  exportName: 'Volunteer hours report',
  signature: ['Volunteer Email', 'Event Name', 'Hours'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Volunteer ID', 'Volunteer Email'],
      fields: [
        { to: 'full_name', from: ['Volunteer Name', 'Volunteer'] },
        { to: 'first_name', from: ['Volunteer Name'], transforms: [FIRST] },
        { to: 'last_name', from: ['Volunteer Name'], transforms: [LAST] },
        { to: 'email', from: ['Volunteer Email', 'Email'] },
        { to: 'roles', from: [], default: 'volunteer' },
      ],
    },
    {
      object: 'volunteer_shift',
      externalIdFrom: ['Shift ID', 'Hour ID', 'Log ID'],
      fields: [
        { to: 'person_id', from: ['Volunteer ID', 'Volunteer Email'] },
        { to: 'started_at', from: ['Event Date', 'Date', 'Check In'], transforms: [DATE] },
        { to: 'ended_at', from: ['Check Out', 'Check Out Time'], transforms: [DATE] },
        { to: 'hours', from: ['Hours', 'Hours Logged', 'Total Hours'], transforms: [NUMBER] },
        { to: 'role', from: ['Role', 'Position'] },
        { to: 'program_name', from: ['Event Name', 'Cause', 'Group'] },
        SHIFT_STATUS,
      ],
    },
  ],
  knownGaps: [
    'POINT records a check in and a check out alongside an hours total. Only the hours column is read, so a total an organizer corrected afterwards wins over the raw timestamps. That is the number the volunteer and the org agreed on.',
    'Causes, groups, and impact badges are not imported.',
  ],
};

export const BETTERIMPACT_HOURS: ConnectorProfile = {
  connector: 'betterimpact',
  exportName: 'Hours report',
  signature: ['Volunteer Number', 'Activity', 'Hours'],
  objects: [
    { object: 'person', externalIdFrom: ['Volunteer Number'], fields: VOLUNTEER_PERSON },
    {
      object: 'volunteer_shift',
      externalIdFrom: ['Hour Entry ID', 'Entry ID'],
      fields: [
        { to: 'person_id', from: ['Volunteer Number'] },
        { to: 'started_at', from: ['Date', 'Activity Date'], transforms: [DATE] },
        { to: 'hours', from: ['Hours', 'Duration', 'Hours Served'], transforms: [NUMBER] },
        { to: 'role', from: ['Activity', 'Activity Name', 'Assignment'] },
        { to: 'program_name', from: ['Program', 'Branch', 'Organization'] },
        SHIFT_STATUS,
      ],
    },
  ],
  knownGaps: [
    'Better Impact can export a duration as hh:mm. The number parser strips the colon, so 2:30 reads as 230 hours rather than 2.5. Export in decimal hours, or the annual total is wrong by two orders of magnitude and nothing downstream looks odd.',
    'Qualifications, availability, and background check state are not imported, which is most of what Better Impact is bought for. The hours are what this model has somewhere to put.',
  ],
};

/* ── Event and ticketing platforms ───────────────────────────────────────── */

export const EVENTBRITE_ATTENDEES: ConnectorProfile = {
  connector: 'eventbrite',
  exportName: 'Attendee report',
  signature: ['Order #', 'Ticket Type', 'Attendee Status'],
  objects: [
    {
      object: 'event',
      externalIdFrom: ['Event ID'],
      fields: [
        { to: 'name', from: ['Event Name', 'Event'] },
        { to: 'starts_at', from: ['Event Start Date', 'Start Date'], transforms: [DATE] },
        { to: 'venue', from: ['Venue Name', 'Venue'] },
      ],
    },
    { object: 'person', externalIdFrom: ['Attendee #', 'Email'], fields: TICKET_BUYER },
    {
      object: 'registration',
      externalIdFrom: ['Attendee #', 'Barcode #'],
      fields: [
        { to: 'event_id', from: ['Event ID', 'Event Name'] },
        { to: 'person_id', from: ['Attendee #', 'Email'] },
        { to: 'ticket_type', from: ['Ticket Type'] },
        { to: 'quantity', from: ['Quantity'], transforms: [NUMBER], default: 1 },
        { to: 'amount_paid', from: ['Total Paid', 'Gross Sales'], transforms: [MONEY] },
        { to: 'checked_in_at', from: ['Check-In Date'], transforms: [DATE] },
        TICKET_STATUS,
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Order #', 'Order ID'],
      fields: [
        { to: 'amount', from: ['Total Paid', 'Gross Sales'], transforms: [MONEY] },
        { to: 'received_at', from: ['Order Date', 'Date'], transforms: [DATE] },
        { to: 'fee_amount', from: ['Eventbrite Fees', 'Fees Paid'], transforms: [MONEY] },
        { to: 'payment_method', from: ['Payment Type', 'Payment Method'] },
        { to: 'event_id', from: ['Event ID', 'Event Name'] },
        { to: 'person_id', from: ['Attendee #', 'Email'] },
        { to: 'kind', from: [], default: 'ticket' },
      ],
    },
  ],
  knownGaps: [
    'One row per attendee, one gift per order number. A multi-seat order therefore lands as a single gift carrying one row amount, because the intake maps rows and never sums them. Compare the imported event total against the Eventbrite gross before reporting it.',
    'Eventbrite splits its charge across an Eventbrite fee column and a payment processing column. Only the first becomes fee_amount; the second rides along in the residue.',
    'A ticket is imported at what was paid, with no deductible split, because Eventbrite has no fair market value column. For a fundraising ticket priced above the meal, that overstates the deductible portion on every receipt.',
    'Custom order questions, discount codes, and promo codes are kept verbatim and are not mapped.',
  ],
};

export const GREATERGIVING_REGISTRATIONS: ConnectorProfile = {
  connector: 'greatergiving',
  exportName: 'Registration report',
  signature: ['Registration ID', 'Package', 'Event Name'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Bidder Number', 'Constituent ID', 'Guest ID'],
      fields: TICKET_BUYER,
    },
    {
      object: 'registration',
      externalIdFrom: ['Registration ID'],
      fields: [
        { to: 'event_id', from: ['Event ID', 'Event Name'] },
        { to: 'person_id', from: ['Bidder Number', 'Constituent ID'] },
        { to: 'ticket_type', from: ['Package', 'Package Name', 'Ticket Type'] },
        { to: 'quantity', from: ['Seats', 'Quantity'], transforms: [NUMBER], default: 1 },
        { to: 'amount_paid', from: ['Amount Paid', 'Total Paid'], transforms: [MONEY] },
        { to: 'checked_in_at', from: ['Check-In Time'], transforms: [DATE] },
        TICKET_STATUS,
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Payment ID', 'Transaction ID'],
      fields: [
        { to: 'amount', from: ['Amount Paid', 'Total Paid'], transforms: [MONEY] },
        { to: 'received_at', from: ['Payment Date', 'Registration Date'], transforms: [DATE] },
        { to: 'deductible_amount', from: ['Deductible Amount'], transforms: [MONEY] },
        { to: 'payment_method', from: ['Payment Type', 'Payment Method'] },
        { to: 'event_id', from: ['Event ID', 'Event Name'] },
        { to: 'person_id', from: ['Bidder Number', 'Constituent ID'] },
        { to: 'kind', from: [], default: 'ticket' },
      ],
    },
  ],
  knownGaps: [
    'A gala ticket priced above the dinner is only split when the export carries a deductible column. Without one the whole ticket reads as deductible, which is the mistake most gala receipts already make and the reason to take this data at all.',
    'Table and seating assignments are not imported.',
    'Where the export carries no event id column the event name fills event_id, so two events sharing a name merge into one. Include the event id column if the report offers it.',
    'Auction purchases and paddle raise are not in this report. Import the auction item report alongside it for the lots, and the payment report for the rest of the revenue.',
  ],
};

export const GREATERGIVING_ITEMS: ConnectorProfile = {
  connector: 'greatergiving',
  exportName: 'Auction item report',
  signature: ['Item Number', 'Item Name', 'Fair Market Value'],
  objects: [
    {
      object: 'auction_lot',
      externalIdFrom: ['Item Number', 'Item Code'],
      fields: [
        { to: 'title', from: ['Item Name', 'Item Description'] },
        { to: 'lot_number', from: ['Item Number', 'Item Code'] },
        { to: 'event_id', from: ['Event ID', 'Event Name'] },
        { to: 'fair_market_value', from: ['Fair Market Value', 'FMV'], transforms: [MONEY] },
        { to: 'starting_bid', from: ['Starting Bid', 'Opening Bid'], transforms: [MONEY] },
        { to: 'final_bid', from: ['Winning Bid', 'Sale Price'], transforms: [MONEY] },
        { to: 'bid_count', from: ['Number of Bids', 'Bids'], transforms: [NUMBER] },
        { to: 'winner_person_id', from: ['Winning Bidder Number'] },
        { to: 'donated_by_person_id', from: ['Donor Number', 'Item Donor Number'] },
        { to: 'status', from: ['Item Status', 'Status'], transforms: [LOT_STATUS] },
      ],
    },
  ],
  knownGaps: [
    'Fair market value is taken as the export states it, and it sets the non-deductible half of the purchase. An item exported with a blank value makes its whole winning bid read as deductible.',
    'Bid history is not imported, only the winning bid and the number of bids.',
    'Winner and donor arrive as Greater Giving bidder numbers, not people. They resolve to humans only when the registration report is imported alongside this one.',
  ],
};

export const BETTERWORLD_CAMPAIGN: ConnectorProfile = {
  connector: 'betterunite',
  exportName: 'Campaign report',
  signature: ['Campaign Name', 'Buyer Email', 'Purchase Type'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Supporter ID', 'Buyer Email'],
      fields: [
        { to: 'full_name', from: ['Buyer Name', 'Supporter Name', 'Name'] },
        { to: 'first_name', from: ['Buyer Name'], transforms: [FIRST] },
        { to: 'last_name', from: ['Buyer Name'], transforms: [LAST] },
        { to: 'email', from: ['Buyer Email', 'Email'] },
        { to: 'phone', from: ['Phone'] },
        { to: 'roles', from: [], default: 'donor' },
      ],
    },
    {
      object: 'gift',
      externalIdFrom: ['Purchase ID', 'Transaction ID', 'Order ID'],
      fields: [
        { to: 'amount', from: ['Amount', 'Total', 'Purchase Amount'], transforms: [MONEY] },
        { to: 'received_at', from: ['Date', 'Purchase Date'], transforms: [DATE] },
        { to: 'fee_amount', from: ['Fees', 'Processing Fee'], transforms: [MONEY] },
        { to: 'net_amount', from: ['Net', 'Net Amount', 'Payout'], transforms: [MONEY] },
        { to: 'payment_method', from: ['Payment Method', 'Payment Type'] },
        { to: 'campaign_id', from: ['Campaign ID', 'Campaign Name'] },
        { to: 'kind', from: ['Purchase Type', 'Type'], transforms: [BW_KIND], default: 'donation' },
      ],
    },
  ],
  knownGaps: [
    'Raffle entries land as gifts of kind other. The model has no raffle kind, and a raffle ticket is not a deductible donation, so calling it one would be worse than leaving it generic.',
    'Item-level auction detail stays in the residue rather than becoming auction lots. This report mixes raffle, ticket and donation rows and only some carry an item, so a lot per row would reject every row that is not one and bury the real import in rejections.',
    'BetterWorld covers its costs through donor tips rather than a platform fee, so a fee column is often absent. Where present, net_amount is read from the export and never derived.',
  ],
};

/** Every gathering profile. Volunteer platforms first, then ticketing. */
export const GATHERING_PROFILES: readonly ConnectorProfile[] = [
  GALAXYDIGITAL_HOURS,
  SIGNUPGENIUS_SIGNUPS,
  POINT_HOURS,
  BETTERIMPACT_HOURS,
  EVENTBRITE_ATTENDEES,
  GREATERGIVING_REGISTRATIONS,
  GREATERGIVING_ITEMS,
  BETTERWORLD_CAMPAIGN,
];
