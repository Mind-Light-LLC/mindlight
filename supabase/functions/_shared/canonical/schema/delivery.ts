import type { CanonicalObject } from './types.ts';

/**
 * The delivery side: what the organization actually did, and for whom.
 *
 * `service_delivery` and `inventory_flow` are the two objects no donor CRM
 * models, which is why a food bank or a human services agency runs a second
 * system and reconciles the two by hand. They are the reason this model is
 * worth publishing rather than just mapping onto an existing CRM schema.
 */

export const event: CanonicalObject = {
  name: 'event',
  describes: 'A gala, run, gathering, or training with a date and attendees.',
  emittedBy: 'Eventbrite, OneCause, Greater Giving, GiveSmart, Classy',
  fields: [
    { name: 'name', type: 'string', tier: 'required', describes: 'Event name.' },
    { name: 'starts_at', type: 'datetime', tier: 'core', describes: 'Start time.' },
    { name: 'ends_at', type: 'datetime', tier: 'core', describes: 'End time.' },
    { name: 'venue', type: 'string', tier: 'core', describes: 'Where.' },
    { name: 'goal_amount', type: 'money', tier: 'core', describes: 'Fundraising target.' },
    {
      name: 'gross_revenue',
      type: 'money',
      tier: 'core',
      describes: 'Total raised, per the source.',
    },
    { name: 'attendee_count', type: 'number', tier: 'core', describes: 'People who came.' },
  ],
};

export const registration: CanonicalObject = {
  name: 'registration',
  describes: 'One person attending one event: a ticket, an RSVP, a table seat.',
  emittedBy: 'Eventbrite, OneCause, Greater Giving, Zeffy, SignUpGenius',
  fields: [
    { name: 'event_id', type: 'id', tier: 'required', describes: 'Event.', references: 'event' },
    { name: 'person_id', type: 'id', tier: 'core', describes: 'Attendee.', references: 'person' },
    { name: 'ticket_type', type: 'string', tier: 'core', describes: 'Tier or table.' },
    { name: 'quantity', type: 'number', tier: 'core', describes: 'Seats on this registration.' },
    { name: 'amount_paid', type: 'money', tier: 'core', describes: 'Paid for the ticket.' },
    {
      name: 'status',
      type: 'enum',
      tier: 'core',
      describes: 'Where the registration stands.',
      values: ['registered', 'attended', 'no_show', 'cancelled', 'waitlisted'],
    },
    { name: 'checked_in_at', type: 'datetime', tier: 'core', describes: 'Arrival scan.' },
  ],
};

export const auctionLot: CanonicalObject = {
  name: 'auction_lot',
  describes: 'One item in an auction, and what it fetched.',
  emittedBy: 'Handbid, OneCause, GiveSmart, Greater Giving, BetterWorld',
  fields: [
    { name: 'title', type: 'string', tier: 'required', describes: 'Item name.' },
    {
      name: 'event_id',
      type: 'id',
      tier: 'core',
      describes: 'Auction it belonged to.',
      references: 'event',
    },
    { name: 'lot_number', type: 'string', tier: 'core', describes: 'Catalog number.' },
    {
      name: 'fair_market_value',
      type: 'money',
      tier: 'core',
      describes: 'Stated value. Sets the non-deductible portion.',
    },
    { name: 'starting_bid', type: 'money', tier: 'core', describes: 'Opening bid.' },
    { name: 'final_bid', type: 'money', tier: 'core', describes: 'Winning bid.' },
    { name: 'bid_count', type: 'number', tier: 'core', describes: 'Number of bids placed.' },
    {
      name: 'donated_by_person_id',
      type: 'id',
      tier: 'core',
      describes: 'Who donated the item.',
      references: 'person',
    },
    {
      name: 'winner_person_id',
      type: 'id',
      tier: 'core',
      describes: 'Who won it.',
      references: 'person',
    },
    {
      name: 'status',
      type: 'enum',
      tier: 'core',
      describes: 'Lot state.',
      values: ['draft', 'active', 'sold', 'unsold', 'withdrawn'],
    },
  ],
};

export const volunteerShift: CanonicalObject = {
  name: 'volunteer_shift',
  describes: 'Time a volunteer actually gave.',
  emittedBy: 'VolunteerHub, Galaxy Digital, POINT, Better Impact, SignUpGenius',
  fields: [
    {
      name: 'person_id',
      type: 'id',
      tier: 'required',
      describes: 'Volunteer.',
      references: 'person',
    },
    { name: 'started_at', type: 'datetime', tier: 'required', describes: 'Shift start.' },
    { name: 'hours', type: 'number', tier: 'required', describes: 'Hours served.' },
    { name: 'ended_at', type: 'datetime', tier: 'core', describes: 'Shift end.' },
    { name: 'role', type: 'string', tier: 'core', describes: 'What they did.' },
    { name: 'program_name', type: 'string', tier: 'core', describes: 'Program supported.' },
    {
      name: 'event_id',
      type: 'id',
      tier: 'core',
      describes: 'Event staffed.',
      references: 'event',
    },
    {
      name: 'status',
      type: 'enum',
      tier: 'core',
      describes: 'Whether the hours are confirmed.',
      values: ['scheduled', 'served', 'no_show', 'cancelled'],
    },
  ],
};

export const serviceDelivery: CanonicalObject = {
  name: 'service_delivery',
  describes:
    'One instance of serving one person: a pantry visit, a case session, a night of shelter.',
  emittedBy: 'Link2Feed, Clarity HMIS, Apricot, ETO, CaseWorthy, CharityTracker, Oasis Insight',
  fields: [
    {
      name: 'person_id',
      type: 'id',
      tier: 'required',
      describes: 'Person served.',
      references: 'person',
    },
    { name: 'occurred_at', type: 'datetime', tier: 'required', describes: 'When.' },
    {
      name: 'service_type',
      type: 'string',
      tier: 'required',
      describes: 'What was delivered, in the source system words.',
    },
    { name: 'program_name', type: 'string', tier: 'core', describes: 'Program it belongs to.' },
    {
      name: 'quantity',
      type: 'number',
      tier: 'core',
      describes: 'Units delivered: meals, nights, sessions.',
    },
    { name: 'unit', type: 'string', tier: 'core', describes: 'What the quantity counts.' },
    {
      name: 'household_size',
      type: 'number',
      tier: 'core',
      describes: 'People covered by this delivery.',
    },
    { name: 'location', type: 'string', tier: 'core', describes: 'Site or branch.' },
    {
      name: 'outcome',
      type: 'string',
      tier: 'extended',
      describes: 'Recorded result, where the source tracks one.',
    },
    {
      name: 'funding_stream',
      type: 'string',
      tier: 'extended',
      describes: 'Grant or programme the service is billed to, e.g. TEFAP.',
    },
  ],
};

export const inventoryFlow: CanonicalObject = {
  name: 'inventory_flow',
  describes: 'Goods moving in or out, by weight or count. The food bank spine.',
  emittedBy: 'Primarius, Ceres, PantrySoft, MealConnect, in-kind logs',
  fields: [
    {
      name: 'direction',
      type: 'enum',
      tier: 'required',
      describes: 'Whether goods arrived or left.',
      values: ['received', 'distributed', 'discarded', 'transferred'],
    },
    { name: 'occurred_at', type: 'datetime', tier: 'required', describes: 'When.' },
    { name: 'quantity', type: 'number', tier: 'required', describes: 'How much.' },
    { name: 'unit', type: 'string', tier: 'required', describes: 'Pounds, cases, meals, items.' },
    {
      name: 'category',
      type: 'string',
      tier: 'core',
      describes: 'Produce, protein, dry goods, non-food.',
    },
    {
      name: 'counterparty_name',
      type: 'string',
      tier: 'core',
      describes: 'Donor site or receiving agency.',
    },
    {
      name: 'organization_id',
      type: 'id',
      tier: 'core',
      describes: 'Counterparty as an org.',
      references: 'organization',
    },
    {
      name: 'estimated_value',
      type: 'money',
      tier: 'core',
      describes: 'Valuation, for in-kind reporting.',
    },
    { name: 'location', type: 'string', tier: 'core', describes: 'Warehouse or branch.' },
    {
      name: 'program_name',
      type: 'string',
      tier: 'extended',
      describes: 'Program the goods served.',
    },
  ],
};

export const engagement: CanonicalObject = {
  name: 'engagement',
  describes: 'A touch: an email opened, a call logged, a meeting held, a form submitted.',
  emittedBy: 'Mailchimp, Constant Contact, CRMs, Granola, Otter, Twilio',
  fields: [
    { name: 'person_id', type: 'id', tier: 'core', describes: 'Who.', references: 'person' },
    { name: 'occurred_at', type: 'datetime', tier: 'required', describes: 'When.' },
    {
      name: 'channel',
      type: 'enum',
      tier: 'required',
      describes: 'How it happened.',
      values: ['email', 'sms', 'call', 'meeting', 'event', 'form', 'mail', 'social'],
    },
    {
      name: 'direction',
      type: 'enum',
      tier: 'core',
      describes: 'Who initiated.',
      values: ['inbound', 'outbound'],
    },
    { name: 'subject', type: 'string', tier: 'core', describes: 'Subject or title.' },
    {
      name: 'campaign_id',
      type: 'id',
      tier: 'core',
      describes: 'Campaign it belonged to.',
      references: 'campaign',
    },
    { name: 'opened', type: 'boolean', tier: 'extended', describes: 'Email opened.' },
    { name: 'clicked', type: 'boolean', tier: 'extended', describes: 'Link clicked.' },
  ],
};

export const note: CanonicalObject = {
  name: 'note',
  describes: 'Free text a human wrote about someone or something.',
  emittedBy: 'Every CRM and case management system',
  fields: [
    { name: 'body', type: 'string', tier: 'required', describes: 'The text.' },
    { name: 'written_at', type: 'datetime', tier: 'core', describes: 'When written.' },
    { name: 'person_id', type: 'id', tier: 'core', describes: 'Subject.', references: 'person' },
    { name: 'author_name', type: 'string', tier: 'core', describes: 'Who wrote it.' },
  ],
};
