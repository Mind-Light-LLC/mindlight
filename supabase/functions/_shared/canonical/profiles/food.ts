import type { ConnectorProfile } from '../profile.ts';

/**
 * The food security stack: what came in, what went out, and who ate.
 *
 * `inventory_flow` and `service_delivery` are the two objects no donor CRM
 * models, and that absence is the whole reason a food bank runs two disconnected
 * systems. The warehouse system knows pounds and knows nothing about households.
 * The intake system knows households and knows nothing about pounds. Every board
 * report in the sector is somebody reconciling those two by hand once a month.
 *
 * ── The three rules these profiles are written to ────────────────────────────
 *
 * 1. DIRECTION IS THE REPORT, NOT A COLUMN. A receipts report is pounds in and a
 *    distribution report is pounds out; neither file says so, because whoever
 *    ran it already knew. So `direction` is a `default:` on every profile here,
 *    and one connector needs one profile per direction. That is why Primarius
 *    appears twice: distribution lives in `services.ts`, receipts below.
 *
 * 2. THE UNIT IS DECLARED, NEVER GUESSED. `unit` is required on `inventory_flow`
 *    and it is pounds for US food banks, except where it is not: ServTracker
 *    counts meals, Oasis records a unit per service type, and PantrySoft reports
 *    a pound total and an item total side by side. A weight read as a meal count
 *    is off by roughly 1.2x and nothing downstream looks wrong afterwards, so
 *    every profile fixes its unit as a default and every one of them says in
 *    `knownGaps` what happens when a real export disagrees.
 *
 * 3. A VISIT AND A TRUCK ARE DIFFERENT OBJECTS. A household receiving food is a
 *    `service_delivery`. Goods moving is an `inventory_flow`. A pantry visit
 *    report is both at once and emits both, which is the one place double
 *    counting is correct: the same food is one service and one movement, the
 *    program is measured on the first and the warehouse on the second.
 *
 * ── Three conventions worth copying ──────────────────────────────────────────
 *
 * `service_delivery.person_id` is REQUIRED, and it is filled from the source
 * system's own client id, the same column the `person` object keys on. A profile
 * that omits it plans the object as unusable and produces zero service rows, so
 * every profile below maps it explicitly.
 *
 * Every profile's `occurred_at` reads a header that also appears in its own
 * `signature`. A profile that claimed the file therefore cannot be missing the
 * date column, which leaves a blank cell as the only way a row can be rejected.
 *
 * Client demographics are deliberately not imported. Household size, city and
 * postal code are enough for coverage and equity reporting, and they are the
 * only client fields anything in the product reads. Race, ethnicity, income,
 * benefits enrolment, disability, immigration status and date of birth are the
 * most sensitive data in the sector and stay in the system of record.
 *
 * These profiles are written from documented and observable shapes, not from a
 * confirmed export per tool. Until a real file from a real org runs through one,
 * its column list is a claim, and the first run is expected to add headers
 * rather than change the structure.
 */

export const CERES_AGENCY_ORDERS: ConnectorProfile = {
  connector: 'ceres',
  exportName: 'Agency order report',
  signature: ['Agency ID', 'Posting Date', 'Document No.'],
  objects: [
    {
      object: 'organization',
      externalIdFrom: ['Agency ID', 'Agency No.', 'Customer No.'],
      fields: [
        { to: 'name', from: ['Agency Name', 'Sell-to Customer Name', 'Customer Name'] },
        { to: 'kind', from: [], default: 'partner_agency' },
        { to: 'address_city', from: ['City', 'Ship-to City'] },
        { to: 'address_state', from: ['State', 'Ship-to State'] },
      ],
    },
    {
      object: 'inventory_flow',
      externalIdFrom: ['Document No.', 'Order No.', 'Entry No.'],
      fields: [
        { to: 'direction', from: [], default: 'distributed' },
        { to: 'occurred_at', from: ['Posting Date'], transforms: [{ kind: 'date' }] },
        { to: 'quantity', from: ['Net Weight', 'Quantity'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: [], default: 'pounds' },
        { to: 'category', from: ['Item Category Code', 'FA Product Category', 'Category'] },
        { to: 'counterparty_name', from: ['Agency Name', 'Sell-to Customer Name'] },
        { to: 'estimated_value', from: ['Line Amount', 'Amount'], transforms: [{ kind: 'money' }] },
        { to: 'location', from: ['Location Code', 'Warehouse'] },
        { to: 'program_name', from: ['Program', 'Program Code'] },
      ],
    },
  ],
  knownGaps: [
    'Quantity is read as pounds. Ceres carries a unit of measure per item line, so an order exported in cases or in eaches lands as pounds unless the quantity column really is the weight column. Confirm the unit of measure before the first import.',
    'Direction is fixed to distributed because this is the agency order report. Receipts, transfers and warehouse adjustments are separate Ceres reports and each needs its own profile.',
    'Item lines below the order are collapsed into whatever the report row already carries. A multi product order taken from an order level report is one flow, not one per product.',
    'Ceres runs on Microsoft Business Central and every food bank customises its report layouts, so these are the Business Central base fields plus the Ceres agency fields, not one confirmed export from one organisation.',
  ],
};

export const PRIMARIUS_RECEIPTS: ConnectorProfile = {
  connector: 'primarius',
  exportName: 'Receipts report',
  signature: ['Donor', 'Receipt Date', 'Net Weight'],
  objects: [
    {
      object: 'organization',
      externalIdFrom: ['Donor ID', 'Donor Number'],
      fields: [
        { to: 'name', from: ['Donor', 'Donor Name'] },
        {
          to: 'kind',
          from: ['Donation Type', 'Donor Type', 'Source'],
          transforms: [
            {
              kind: 'enum',
              values: {
                retail: 'corporate',
                manufacturer: 'corporate',
                grower: 'corporate',
                wholesale: 'corporate',
                purchased: 'vendor',
                church: 'congregation',
                'food drive': 'other',
                usda: 'other',
              },
            },
          ],
          default: 'corporate',
        },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
      ],
    },
    {
      object: 'inventory_flow',
      externalIdFrom: ['Receipt Number', 'Receipt No.', 'Transaction ID'],
      fields: [
        { to: 'direction', from: [], default: 'received' },
        { to: 'occurred_at', from: ['Receipt Date'], transforms: [{ kind: 'date' }] },
        { to: 'quantity', from: ['Net Weight', 'Gross Weight'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: [], default: 'pounds' },
        { to: 'category', from: ['FA Product Category', 'Product Category', 'Category'] },
        { to: 'counterparty_name', from: ['Donor', 'Donor Name'] },
        { to: 'estimated_value', from: ['Value'], transforms: [{ kind: 'money' }] },
        { to: 'location', from: ['Warehouse', 'Branch'] },
        { to: 'program_name', from: ['Program', 'Program Code'] },
      ],
    },
  ],
  knownGaps: [
    'This is the pounds in half of Primarius. The distribution report is the pounds out half, and neither throughput, shrink, nor days of inventory means anything until both are imported.',
    'Gross weight is accepted only when net weight is absent. A file carrying both keeps net, so pallet and container tare is not visible.',
    'Donation type is mapped onto the canonical organization kinds and a type the map does not list falls through into kind verbatim. Read kind after the first import rather than assuming the map covered the file.',
    'USDA, TEFAP and CSFP receipts land as ordinary received flows. The commodity programme is carried only where the file names it in a category or program column.',
  ],
};

export const MEALCONNECT_PICKUPS: ConnectorProfile = {
  connector: 'mealconnect',
  exportName: 'Donation pickup report',
  signature: ['Donation ID', 'Pickup Date', 'Weight'],
  objects: [
    {
      object: 'organization',
      externalIdFrom: ['Donor ID', 'Donor Site ID', 'Store Number'],
      fields: [
        { to: 'name', from: ['Donor', 'Donor Name', 'Store'] },
        { to: 'kind', from: [], default: 'corporate' },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State'] },
      ],
    },
    {
      object: 'inventory_flow',
      externalIdFrom: ['Donation ID', 'Pickup ID'],
      fields: [
        { to: 'direction', from: [], default: 'received' },
        { to: 'occurred_at', from: ['Pickup Date'], transforms: [{ kind: 'date' }] },
        { to: 'quantity', from: ['Actual Weight', 'Weight'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: [], default: 'pounds' },
        { to: 'category', from: ['Food Category', 'Category', 'Food Type'] },
        { to: 'counterparty_name', from: ['Donor', 'Donor Name', 'Store'] },
        { to: 'estimated_value', from: ['Value'], transforms: [{ kind: 'money' }] },
        { to: 'location', from: ['Agency', 'Receiving Agency', 'Location'] },
      ],
    },
  ],
  knownGaps: [
    'Weight is read as pounds, which is what a pickup record carries. MealConnect also shows a meals figure derived by dividing pounds by the 1.2 pounds per meal convention, and that derived number is deliberately not imported: taking both would count the same food twice.',
    'Estimated weight is accepted only when actual weight is absent, so a file carrying both keeps the collected figure and the scheduled versus collected variance is not visible.',
    'Direction is fixed to received because this is the pickup report. Onward distribution of rescued food is a separate movement and comes from the distributing system.',
    'Pickup status is not modelled. Every row lands as received, so a file that still contains cancelled or missed pickups overstates pounds in until those rows are filtered out at export time.',
  ],
};

export const PANTRYSOFT_VISITS: ConnectorProfile = {
  connector: 'pantrysoft',
  exportName: 'Client visit report',
  signature: ['Client Number', 'Visit Date', 'Pounds'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client Number', 'Client ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_postal', from: ['Zip Code', 'Zip', 'Postal Code'] },
        {
          to: 'household_size',
          from: ['Household Size', 'Family Size'],
          transforms: [{ kind: 'number' }],
        },
        { to: 'roles', from: [], default: 'client' },
      ],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Visit ID', 'Visit Number'],
      fields: [
        { to: 'person_id', from: ['Client Number', 'Client ID'] },
        { to: 'occurred_at', from: ['Visit Date', 'Check In'], transforms: [{ kind: 'date' }] },
        { to: 'service_type', from: ['Visit Type'], default: 'food_assistance' },
        { to: 'program_name', from: ['Program', 'Pantry'] },
        {
          to: 'household_size',
          from: ['Household Size', 'Family Size'],
          transforms: [{ kind: 'number' }],
        },
        { to: 'location', from: ['Pantry', 'Site', 'Location'] },
        { to: 'quantity', from: ['Pounds', 'Weight'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: [], default: 'pounds' },
      ],
    },
    {
      object: 'inventory_flow',
      externalIdFrom: ['Visit ID', 'Visit Number'],
      fields: [
        { to: 'direction', from: [], default: 'distributed' },
        { to: 'occurred_at', from: ['Visit Date', 'Check In'], transforms: [{ kind: 'date' }] },
        { to: 'quantity', from: ['Pounds', 'Weight'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: [], default: 'pounds' },
        { to: 'category', from: ['Item Category', 'Category'] },
        { to: 'location', from: ['Pantry', 'Site', 'Location'] },
      ],
    },
  ],
  knownGaps: [
    'One visit row becomes two records on purpose: a service delivery, because a household received food, and an inventory flow, because those pounds left the building. Adding the two together double counts.',
    'The inventory flow carries no counterparty. The recipient is a household, and a client name does not belong in a field that names partner agencies.',
    'PantrySoft reports a pound total and an item total side by side. This profile reads the pound column and calls it pounds; an install that records bags or items instead lands those counts under a pounds unit, which is wrong. Check the column before the first import.',
    'If the export labels the client column Client ID rather than Client Number, this profile does not claim the file and the Link2Feed visit profile may claim it instead. Add the observed header here after the first real export.',
    'Client demographics beyond household size, city and postal code are deliberately not imported.',
  ],
};

export const OASIS_SERVICE_HISTORY: ConnectorProfile = {
  connector: 'oasisinsight',
  exportName: 'Service history report',
  signature: ['Case Number', 'Service Date', 'Service Provided'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client ID', 'Client Number'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_postal', from: ['Zip Code', 'Zip', 'Postal Code'] },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'roles', from: [], default: 'client' },
      ],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Service ID', 'Case Number'],
      fields: [
        { to: 'person_id', from: ['Client ID', 'Client Number'] },
        { to: 'occurred_at', from: ['Service Date'], transforms: [{ kind: 'date' }] },
        { to: 'service_type', from: ['Service Provided', 'Service', 'Assistance Type'] },
        { to: 'program_name', from: ['Program', 'Category'] },
        { to: 'quantity', from: ['Quantity', 'Units'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: ['Unit', 'Unit of Measure'] },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'location', from: ['Organization', 'Agency', 'Site'] },
        { to: 'outcome', from: ['Outcome', 'Result', 'Disposition'] },
        { to: 'funding_stream', from: ['Funding Source', 'Fund'] },
      ],
    },
  ],
  knownGaps: [
    'This is the one profile in the family whose unit comes from the file rather than a default. Oasis records a unit per service type, so a rent payment, a night of shelter and a box of food share one quantity column and mean three different things. A row with no unit column lands with a bare quantity, which is the honest reading and not a number to add up.',
    'Oasis Insight is a shared network and the same household can appear from several member agencies. Records key on the client id in this file only, and cross agency deduplication is not attempted.',
    'A row whose service column is blank is rejected with a stated reason rather than guessed at. What was delivered is required, and there is no honest default across a system that carries rent, utilities, food and shelter in one column.',
    'Needs assessments, referrals between agencies, and case notes are not imported. Client demographics beyond household size, city and postal code are deliberately not imported.',
  ],
};

export const SERVTRACKER_DELIVERIES: ConnectorProfile = {
  connector: 'servtracker',
  exportName: 'Meal delivery report',
  signature: ['Client ID', 'Route', 'Delivery Date'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client ID', 'Participant ID'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_postal', from: ['Zip Code', 'Zip', 'Postal Code'] },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'roles', from: [], default: 'client' },
      ],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Delivery ID', 'Service ID'],
      fields: [
        { to: 'person_id', from: ['Client ID', 'Participant ID'] },
        { to: 'occurred_at', from: ['Delivery Date'], transforms: [{ kind: 'date' }] },
        { to: 'service_type', from: ['Meal Type'], default: 'home_delivered_meal' },
        { to: 'program_name', from: ['Program', 'Route'] },
        { to: 'quantity', from: ['Meals Delivered', 'Meals'], transforms: [{ kind: 'number' }] },
        { to: 'unit', from: [], default: 'meals' },
        { to: 'location', from: ['Route', 'Site', 'Center'] },
        { to: 'funding_stream', from: ['Funding Source', 'Contract'] },
      ],
    },
  ],
  knownGaps: [
    'Quantity is read as meals, not pounds. This is the one profile in the family whose unit is a count rather than a weight, and a ServTracker report carrying a weight column instead would land that weight under a meals unit. Confirm the column before the first import.',
    'Meals are not also emitted as an inventory flow. The same meal would then be counted once as a service and once as goods out, and the service is the number a senior nutrition programme is measured on.',
    'Client street addresses are not imported. A home delivered meal roster is a list of the home addresses of elderly people living alone, nothing in the product reads it, and city and postal code are enough for coverage reporting.',
    'Routes, drivers and delivery windows are not imported. Congregate site meals and home delivered meals both land as service deliveries, separated only by the meal type or program text the file carries.',
  ],
};

export const PLENTIFUL_RESERVATIONS: ConnectorProfile = {
  connector: 'plentiful',
  exportName: 'Reservation report',
  signature: ['Reservation ID', 'Reservation Date', 'Pantry'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Client ID', 'Household ID'],
      fields: [
        { to: 'address_city', from: ['City'] },
        { to: 'address_postal', from: ['Zip Code', 'Zip', 'Postal Code'] },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'roles', from: [], default: 'client' },
      ],
    },
    {
      object: 'service_delivery',
      externalIdFrom: ['Reservation ID'],
      fields: [
        { to: 'person_id', from: ['Client ID', 'Household ID'] },
        { to: 'occurred_at', from: ['Reservation Date'], transforms: [{ kind: 'date' }] },
        { to: 'service_type', from: ['Service'], default: 'food_assistance' },
        { to: 'program_name', from: ['Program', 'Pantry'] },
        { to: 'household_size', from: ['Household Size'], transforms: [{ kind: 'number' }] },
        { to: 'location', from: ['Pantry', 'Site', 'Location'] },
        {
          to: 'outcome',
          from: ['Status', 'Reservation Status'],
          transforms: [
            {
              kind: 'enum',
              values: {
                'checked in': 'served',
                'checked-in': 'served',
                attended: 'served',
                'no show': 'no_show',
                'no-show': 'no_show',
                cancelled: 'cancelled',
                booked: 'reserved',
              },
            },
          ],
        },
      ],
    },
  ],
  knownGaps: [
    'A reservation is not a visit. Cancellations and no shows import as rows carrying that outcome, because a profile cannot reject a row by value. Counting households served means filtering on outcome, never counting rows.',
    'No quantity and no unit. Plentiful books the appointment and never weighs the food, so pounds for the same visit live in the pantry inventory system and the two have to be joined on the site and the date. This is the split the canonical model exists to close, showing up inside a single pantry.',
    'Plentiful identifies households by phone number. That number is deliberately neither imported nor used as the record key, so an export with no client or household id column collapses every row onto one synthesised person. Confirm the file carries an id column before importing people from it.',
    'Names are not imported. A reservation carries a phone and a household, not a person, and inventing a client identity from it would be a guess.',
    'Queue position, wait time, and the language the reservation was made in are not imported.',
  ],
};

export const FOOD_PROFILES: readonly ConnectorProfile[] = [
  CERES_AGENCY_ORDERS,
  PRIMARIUS_RECEIPTS,
  MEALCONNECT_PICKUPS,
  PANTRYSOFT_VISITS,
  OASIS_SERVICE_HISTORY,
  SERVTRACKER_DELIVERIES,
  PLENTIFUL_RESERVATIONS,
];
