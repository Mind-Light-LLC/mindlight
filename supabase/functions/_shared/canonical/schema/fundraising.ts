import type { CanonicalObject } from './types.ts';

/**
 * The money side of the model: who gives, what they give, and what it is for.
 *
 * Split from `objects.ts` when that file passed the 400-line hard cap. The seam
 * is the sector's own division of labour: these seven objects are what a
 * development director owns, and `delivery.ts` holds what a program director
 * owns. Almost every nonprofit runs two systems along exactly this line, which
 * is the split the canonical model exists to bridge.
 */

export const person: CanonicalObject = {
  name: 'person',
  describes: 'A human: donor, member, volunteer, client, attendee, or all four.',
  emittedBy: 'Every CRM, every intake system, every ticketing platform',
  fields: [
    { name: 'first_name', type: 'string', tier: 'core', describes: 'Given name.' },
    { name: 'last_name', type: 'string', tier: 'core', describes: 'Family name.' },
    { name: 'full_name', type: 'string', tier: 'core', describes: 'Whole name when unsplit.' },
    { name: 'email', type: 'string', tier: 'core', describes: 'Primary email.' },
    { name: 'phone', type: 'string', tier: 'core', describes: 'Primary phone.' },
    {
      name: 'roles',
      type: 'enum',
      tier: 'core',
      describes: 'How this person relates to the organization. Multiple allowed.',
      values: ['donor', 'volunteer', 'client', 'member', 'attendee', 'board', 'staff'],
    },
    {
      name: 'household_id',
      type: 'id',
      tier: 'core',
      describes: 'Household grouping.',
      references: 'person',
    },
    {
      name: 'organization_id',
      type: 'id',
      tier: 'core',
      describes: 'Employer or affiliated org.',
      references: 'organization',
    },
    { name: 'address_line1', type: 'string', tier: 'core', describes: 'Street address.' },
    { name: 'address_city', type: 'string', tier: 'core', describes: 'City.' },
    { name: 'address_state', type: 'string', tier: 'core', describes: 'State or province.' },
    { name: 'address_postal', type: 'string', tier: 'core', describes: 'Postal or ZIP code.' },
    { name: 'address_country', type: 'string', tier: 'extended', describes: 'ISO country.' },
    {
      name: 'birth_date',
      type: 'date',
      tier: 'extended',
      describes: 'Date of birth, where collected.',
    },
    {
      name: 'household_size',
      type: 'number',
      tier: 'extended',
      describes: 'People in household, from intake.',
    },
    { name: 'consent_email', type: 'boolean', tier: 'core', describes: 'May be emailed.' },
    {
      name: 'do_not_contact',
      type: 'boolean',
      tier: 'core',
      describes: 'Suppressed from all outreach.',
    },
    {
      name: 'tags',
      type: 'string',
      tier: 'core',
      describes: 'Free labels from the source system.',
    },
  ],
};

export const organization: CanonicalObject = {
  name: 'organization',
  describes: 'A company, foundation, congregation, or partner agency.',
  emittedBy: 'CRMs (Account), grant systems (Funder), food banks (Agency)',
  fields: [
    { name: 'name', type: 'string', tier: 'required', describes: 'Legal or common name.' },
    { name: 'ein', type: 'string', tier: 'core', describes: 'US tax id, where known.' },
    {
      name: 'kind',
      type: 'enum',
      tier: 'core',
      describes: 'What role it plays.',
      values: ['funder', 'corporate', 'congregation', 'partner_agency', 'vendor', 'other'],
    },
    { name: 'email', type: 'string', tier: 'core', describes: 'Primary contact email.' },
    { name: 'address_city', type: 'string', tier: 'core', describes: 'City.' },
    { name: 'address_state', type: 'string', tier: 'core', describes: 'State or province.' },
  ],
};

export const gift: CanonicalObject = {
  name: 'gift',
  describes: 'Money received: a donation, a winning bid, a ticket, a sponsorship.',
  emittedBy: 'Every CRM, payment processor, auction platform, and ticketing tool',
  fields: [
    { name: 'amount', type: 'money', tier: 'required', describes: 'Gross amount received.' },
    {
      name: 'received_at',
      type: 'datetime',
      tier: 'required',
      describes: 'When the money arrived.',
    },
    { name: 'currency', type: 'string', tier: 'core', describes: 'ISO 4217. Defaults to USD.' },
    {
      name: 'person_id',
      type: 'id',
      tier: 'core',
      describes: 'Who gave it.',
      references: 'person',
    },
    {
      name: 'organization_id',
      type: 'id',
      tier: 'core',
      describes: 'Org that gave it.',
      references: 'organization',
    },
    {
      name: 'campaign_id',
      type: 'id',
      tier: 'core',
      describes: 'Campaign or appeal.',
      references: 'campaign',
    },
    {
      name: 'event_id',
      type: 'id',
      tier: 'core',
      describes: 'Event it came in at.',
      references: 'event',
    },
    {
      name: 'kind',
      type: 'enum',
      tier: 'core',
      describes: 'What kind of money this is. Drives revenue reporting.',
      values: [
        'donation',
        'auction_purchase',
        'paddle_raise',
        'ticket',
        'sponsorship',
        'membership',
        'grant_payment',
        'in_kind',
        'other',
      ],
    },
    {
      name: 'deductible_amount',
      type: 'money',
      tier: 'core',
      describes: 'Tax-deductible portion. Differs from amount at auctions and galas.',
    },
    { name: 'fee_amount', type: 'money', tier: 'core', describes: 'Processing fee withheld.' },
    { name: 'net_amount', type: 'money', tier: 'core', describes: 'What actually landed.' },
    {
      name: 'payment_method',
      type: 'string',
      tier: 'core',
      describes: 'Card, check, ACH, cash, stock.',
    },
    { name: 'fund', type: 'string', tier: 'core', describes: 'Restricted fund or designation.' },
    { name: 'appeal', type: 'string', tier: 'core', describes: 'Solicitation that produced it.' },
    {
      name: 'is_anonymous',
      type: 'boolean',
      tier: 'core',
      describes: 'Donor asked not to be named.',
    },
    {
      name: 'soft_credit_person_id',
      type: 'id',
      tier: 'extended',
      describes: 'Credited without being the payer.',
      references: 'person',
    },
    {
      name: 'recurring_gift_id',
      type: 'id',
      tier: 'core',
      describes: 'Series this instalment belongs to.',
      references: 'recurring_gift',
    },
    {
      name: 'auction_lot_id',
      type: 'id',
      tier: 'core',
      describes: 'Lot purchased.',
      references: 'auction_lot',
    },
  ],
};

export const pledge: CanonicalObject = {
  name: 'pledge',
  describes: 'Money promised but not yet received.',
  emittedBy: 'CRMs, capital campaign tools, gala paddle raise',
  fields: [
    { name: 'amount', type: 'money', tier: 'required', describes: 'Total promised.' },
    { name: 'pledged_at', type: 'date', tier: 'required', describes: 'When it was promised.' },
    {
      name: 'person_id',
      type: 'id',
      tier: 'core',
      describes: 'Who promised.',
      references: 'person',
    },
    {
      name: 'organization_id',
      type: 'id',
      tier: 'core',
      describes: 'Org that promised.',
      references: 'organization',
    },
    {
      name: 'campaign_id',
      type: 'id',
      tier: 'core',
      describes: 'Campaign.',
      references: 'campaign',
    },
    { name: 'amount_fulfilled', type: 'money', tier: 'core', describes: 'Paid against it so far.' },
    { name: 'due_at', type: 'date', tier: 'core', describes: 'When the next instalment is due.' },
    {
      name: 'schedule',
      type: 'string',
      tier: 'extended',
      describes: 'Instalment plan, as written.',
    },
  ],
};

export const recurringGift: CanonicalObject = {
  name: 'recurring_gift',
  describes: 'A standing commitment that generates gifts on a schedule.',
  emittedBy: 'Stripe, Donorbox, Bloomerang, Classy, Givebutter',
  fields: [
    {
      name: 'person_id',
      type: 'id',
      tier: 'core',
      describes: 'Who committed.',
      references: 'person',
    },
    { name: 'amount', type: 'money', tier: 'required', describes: 'Amount per period.' },
    {
      name: 'frequency',
      type: 'enum',
      tier: 'required',
      describes: 'How often it charges.',
      values: ['weekly', 'biweekly', 'monthly', 'quarterly', 'annually'],
    },
    {
      name: 'status',
      type: 'enum',
      tier: 'core',
      describes: 'Whether it is still running.',
      values: ['active', 'paused', 'lapsed', 'cancelled', 'completed'],
    },
    { name: 'started_at', type: 'date', tier: 'core', describes: 'First charge.' },
    { name: 'ended_at', type: 'date', tier: 'core', describes: 'Last charge, if stopped.' },
  ],
};

export const campaign: CanonicalObject = {
  name: 'campaign',
  describes: 'A fundraising effort money is attributed to.',
  emittedBy: 'Every CRM, every peer-to-peer platform',
  fields: [
    { name: 'name', type: 'string', tier: 'required', describes: 'What it is called.' },
    { name: 'goal_amount', type: 'money', tier: 'core', describes: 'Target.' },
    {
      name: 'raised_amount',
      type: 'money',
      tier: 'core',
      describes: 'Raised, per the source system.',
    },
    { name: 'started_at', type: 'date', tier: 'core', describes: 'Start.' },
    { name: 'ended_at', type: 'date', tier: 'core', describes: 'End.' },
    {
      name: 'fund',
      type: 'string',
      tier: 'extended',
      describes: 'Fund the proceeds are restricted to.',
    },
  ],
};

export const grant: CanonicalObject = {
  name: 'grant',
  describes: 'A funder relationship with a lifecycle: applied, awarded, reported.',
  emittedBy: 'Instrumentl, Submittable, Foundant, Fluxx, CRMs',
  fields: [
    { name: 'funder_name', type: 'string', tier: 'required', describes: 'Who is giving.' },
    {
      name: 'organization_id',
      type: 'id',
      tier: 'core',
      describes: 'Funder as an org.',
      references: 'organization',
    },
    { name: 'amount_requested', type: 'money', tier: 'core', describes: 'Asked for.' },
    { name: 'amount_awarded', type: 'money', tier: 'core', describes: 'Granted.' },
    {
      name: 'status',
      type: 'enum',
      tier: 'core',
      describes: 'Where it is in the lifecycle.',
      values: [
        'researching',
        'applying',
        'submitted',
        'awarded',
        'declined',
        'reporting',
        'closed',
      ],
    },
    { name: 'submitted_at', type: 'date', tier: 'core', describes: 'Application date.' },
    { name: 'decision_at', type: 'date', tier: 'core', describes: 'Decision date.' },
    { name: 'report_due_at', type: 'date', tier: 'core', describes: 'Next report deadline.' },
    { name: 'period_start', type: 'date', tier: 'core', describes: 'Grant period start.' },
    { name: 'period_end', type: 'date', tier: 'core', describes: 'Grant period end.' },
  ],
};
