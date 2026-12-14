import type { ConnectorProfile } from '../profile.ts';

/**
 * Food banks, pantries, and case management.
 *
 * This is the half of the sector nobody builds integrations for, and the half
 * where the canonical model earns its keep. A food bank's most important number
 * is pounds distributed; a pantry's is households served; a case management
 * system's is services delivered. All three are the same two objects,
 * `service_delivery` and `inventory_flow`, and no donor CRM has a place to put
 * either.
 *
 * These profiles are written from the documented shape of each export. They are
 * the honest starting point rather than the finished answer: until we run a real
 * file from a real org through one, its column list is a claim. Each carries the
 * ambiguities we already know about in `knownGaps`, and a first run against a
 * live export is expected to add columns, not rewrite the structure.
 */

export const LINK2FEED_VISITS: ConnectorProfile = {
  connector: 'link2feed',
  exportName: 'Visit report',
  signature: ['Client ID', 'Visit Date', 'Household Size'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'address_postal', from: ['Postal Code', 'Zip Code', 'Zip'] },
        { to: 'address_city', from: ['City'] },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'birth_date', from: ['Date of Birth', 'DOB'], transforms: [{ kind: 'date' }] },
        { to: 'roles', from: [], default: 'client' },
      ],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Visit ID'],
      fields: [
        // Same column the `person` above uses as its external id, so the two
        // join inside one import. Without this the object plans as UNUSABLE
        // (person_id is required tier) and every visit row is dropped, which is
        // exactly what shipped: a pantry import produced clients and no visits.
        { to: 'person_id', from: ['Client ID'] },
        { to: 'occurred_at', from: ['Visit Date'], transforms: [{ kind: 'date' }] },
        { to: 'service_type', from: ['Service', 'Program'], default: 'food_assistance' },
        { to: 'program_name', from: ['Program', 'Site'] },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'location', from: ['Site', 'Location', 'Agency'] },
        { to: 'funding_stream', from: ['Funding Source', 'Program Type'] },
        { to: 'quantity', from: ['Pounds', 'Weight'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: [], default: 'pounds' },
      ],
    },
  ],
  knownGaps: [
    'Client demographics beyond household size and postal code are not imported, by choice. They are the most sensitive fields in the file and nothing in the product reads them yet.',
    'Dietary and referral notes are kept verbatim but are not searchable.',
  ],
};

export const PRIMARIUS_DISTRIBUTION: ConnectorProfile = {
  connector: 'primarius',
  exportName: 'Distribution report',
  signature: ['Agency', 'Distribution Date', 'Net Weight'],
  objects: [
    {
      object: 'organization',
      externalIdFrom: ['Agency ID', 'Agency Number'],
      fields: [
        { to: 'name', from: ['Agency', 'Agency Name'] },
        { to: 'kind', from: [], default: 'partner_agency' },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
      ],
    },
    {
      object: 'inventory_flow',
      externalIdFrom: ['Transaction ID', 'Order Number'],
      fields: [
        { to: 'direction', from: [], default: 'distributed' },
        {
          to: 'occurred_at',
          from: ['Distribution Date', 'Ship Date'],
          transforms: [{ kind: 'date' }],
        },
        {
          to: 'quantity',
          from: ['Net Weight', 'Pounds', 'Weight'],
          transforms: [{ kind: 'number' }],
        },
        { to: 'unit', from: [], default: 'pounds' },
        { to: 'category', from: ['Category', 'Food Category', 'Product Category'] },
        { to: 'counterparty_name', from: ['Agency', 'Agency Name'] },
        {
          to: 'estimated_value',
          from: ['Value', 'Extended Value'],
          transforms: [{ kind: 'money' }],
        },
        { to: 'location', from: ['Warehouse', 'Branch'] },
      ],
    },
  ],
  knownGaps: [
    'Individual product lines are collapsed into category totals.',
    'Receipts (pounds in) come from a separate report; import both to close the loop on throughput.',
  ],
};

export const CLARITY_HMIS_ENROLLMENTS: ConnectorProfile = {
  connector: 'clarityhmis',
  exportName: 'Enrollment report',
  signature: ['Client Unique ID', 'Project Name', 'Project Start Date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client Unique ID', 'Personal ID'],
      fields: [
        { to: 'roles', from: [], default: 'client' },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
      ],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Enrollment ID'],
      fields: [
        { to: 'person_id', from: ['Client Unique ID', 'Personal ID'] },
        { to: 'occurred_at', from: ['Project Start Date'], transforms: [{ kind: 'date' }] },
        { to: 'service_type', from: ['Project Type'], default: 'housing' },
        { to: 'program_name', from: ['Project Name'] },
        { to: 'outcome', from: ['Destination', 'Exit Destination'] },
        { to: 'funding_stream', from: ['Funding Source', 'CoC Code'] },
      ],
    },
  ],
  knownGaps: [
    'No HUD demographic or assessment fields are imported. They are protected client data and belong in the HMIS, which stays the system of record.',
    'Exit dates are not modelled as their own object yet, so a stay reads as a start plus a destination.',
  ],
};

export const VOLUNTEERHUB_HOURS: ConnectorProfile = {
  connector: 'volunteerhub',
  exportName: 'Hours report',
  signature: ['Username', 'Event Name', 'Hours'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Username', 'User ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'email', from: ['Email'] },
        { to: 'roles', from: [], default: 'volunteer' },
      ],
    },
    {
      object: 'volunteer_shift',
      externalIdFrom: ['Registration ID'],
      fields: [
        { to: 'person_id', from: ['Username', 'User ID'] },
        {
          to: 'started_at',
          from: ['Start Time', 'Event Date', 'Date'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'ended_at', from: ['End Time'], transforms: [{ kind: 'date' }] },
        { to: 'hours', from: ['Hours', 'Hours Served'], transforms: [{ kind: 'number' }] },
        { to: 'role', from: ['Position', 'Role', 'Job'] },
        { to: 'program_name', from: ['Event Name', 'Program'] },
        {
          to: 'status',
          from: ['Attendance', 'Status'],
          transforms: [
            {
              kind: 'enum',
              values: {
                attended: 'served',
                'checked in': 'served',
                'no show': 'no_show',
                cancelled: 'cancelled',
              },
            },
          ],
          default: 'served',
        },
      ],
    },
  ],
  knownGaps: ['Volunteer qualifications and background check status are not imported.'],
};

export const SERVICE_PROFILES: readonly ConnectorProfile[] = [
  LINK2FEED_VISITS,
  PRIMARIUS_DISTRIBUTION,
  CLARITY_HMIS_ENROLLMENTS,
  VOLUNTEERHUB_HOURS,
];
