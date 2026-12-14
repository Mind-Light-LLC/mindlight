import type { ConnectorProfile } from '../profile.ts';
import { spellings } from './spellings.ts';

/**
 * Email marketing exports: Mailchimp and Constant Contact.
 *
 * Split out of `funding.ts` on 2026-08-20. That file opened by naming itself
 * "grants and email marketing: the two families", so the seam was already
 * written down; a repo-wide prettier pass expanded it past the 400-line cap and
 * made cutting along that seam due rather than optional.
 *
 * A grant is a forecast and a campaign is a record of something already sent,
 * so the two halves share a shape and almost nothing else. What they do share
 * is `spellings`, which is why that helper is now a sibling module.
 */

/* ── Marketing ───────────────────────────────────────────────────────────── */

export const MAILCHIMP_AUDIENCE: ConnectorProfile = {
  connector: 'mailchimp',
  exportName: 'Audience export',
  signature: ['Email Address', 'OPTIN_TIME', 'MEMBER_RATING'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['EUID', 'LEID', 'Email Address'],
      fields: [
        { to: 'first_name', from: ['First Name', 'FNAME'] },
        { to: 'last_name', from: ['Last Name', 'LNAME'] },
        { to: 'email', from: ['Email Address', 'EMAIL'] },
        { to: 'phone', from: ['Phone', 'PHONE'] },
        { to: 'address_city', from: ['City'] },
        { to: 'address_state', from: ['State', 'REGION'] },
        { to: 'address_postal', from: ['Zip', 'Postal Code'] },
        { to: 'address_country', from: ['Country', 'CC'] },
        { to: 'tags', from: ['Tags', 'TAGS'] },
        {
          to: 'consent_email',
          from: ['Status', 'Subscriber Status'],
          transforms: [
            {
              kind: 'enum',
              values: {
                subscribed: 'true',
                unsubscribed: 'false',
                cleaned: 'false',
                pending: 'false',
                transactional: 'false',
                archived: 'false',
                nonsubscribed: 'false',
              },
            },
            { kind: 'boolean' },
          ],
        },
        {
          to: 'source_updated_at',
          from: ['LAST_CHANGED', 'Last Changed'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
    {
      object: 'engagement',
      externalIdFrom: ['EUID', 'LEID', 'Email Address'],
      fields: [
        {
          to: 'occurred_at',
          from: ['OPTIN_TIME', 'CONFIRM_TIME', 'Opt-in Time'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'channel', from: [], default: 'email' },
        { to: 'direction', from: [], default: 'inbound' },
        { to: 'subject', from: [], default: 'List opt-in' },
      ],
    },
  ],
  knownGaps: [
    'A Mailchimp subscriber is not necessarily a donor, so roles is left empty rather than defaulted. The canonical role set has no subscriber value and inventing one would put strangers in the donor list.',
    'The Birthday merge field is deliberately unmapped. Mailchimp stores it without a year, so it cannot become a date, and mapping it would consume the column and drop the value instead of preserving it in the residue.',
    'Subscriber status collapses to a yes or no on consent_email. The difference between unsubscribed, cleaned, pending and transactional is not preserved on the person, only in the residue.',
    "Only the opt-in itself becomes an engagement. Opens and clicks are not in an audience export; they need the campaign report, and per-recipient opens need Mailchimp's separate email activity export, which is not profiled yet.",
    'Custom merge fields, groups, interests, and e-commerce history ride along verbatim and are not queryable.',
  ],
};

export const MAILCHIMP_CAMPAIGN_PERFORMANCE: ConnectorProfile = {
  connector: 'mailchimp',
  exportName: 'Campaign performance export',
  signature: ['Title', 'Send Date', 'Unique Opens'],
  objects: [
    {
      object: 'campaign',
      externalIdFrom: ['Unique Id', 'Campaign ID', 'Web ID'],
      fields: [
        { to: 'name', from: ['Title', 'Campaign Title', 'Campaign Name'] },
        { to: 'started_at', from: ['Send Date', 'Send Time'], transforms: [{ kind: 'date' }] },
      ],
    },
    {
      object: 'engagement',
      externalIdFrom: ['Unique Id', 'Campaign ID', 'Web ID'],
      fields: [
        { to: 'occurred_at', from: ['Send Date', 'Send Time'], transforms: [{ kind: 'date' }] },
        { to: 'channel', from: [], default: 'email' },
        { to: 'direction', from: [], default: 'outbound' },
        { to: 'subject', from: ['Subject', 'Subject Line'] },
      ],
    },
  ],
  knownGaps: [
    'This report is one row per campaign, so it produces ONE engagement for the send, not one per recipient. Recipient counts, unique opens, total opens, clicks, bounces and unsubscribes are aggregates with nowhere to live on an object that models a single touch, and they stay verbatim in the residue.',
    "Nothing here links a campaign to the people who received it. Attributing opens or clicks to a person needs Mailchimp's per-member email activity export, which is a different file and not profiled yet.",
    'Campaign goal and raised amounts are not in a Mailchimp report. Revenue attribution needs the e-commerce report and is not imported, so an imported campaign will read as having raised nothing.',
  ],
};

export const CONSTANT_CONTACT_CONTACTS: ConnectorProfile = {
  connector: 'constantcontact',
  exportName: 'Contacts export',
  signature: ['Email Address', 'Lists', 'Company Name'],
  objects: [
    {
      object: 'person',
      externalIdFrom: ['Contact ID', 'Email Address'],
      fields: [
        { to: 'first_name', from: ['First Name'] },
        { to: 'last_name', from: ['Last Name'] },
        { to: 'email', from: ['Email Address', 'Email'] },
        {
          to: 'phone',
          from: [
            'Phone - Mobile',
            'Cell Phone',
            'Mobile Phone',
            'Phone',
            'Home Phone',
            'Phone - Home',
          ],
        },
        {
          to: 'address_line1',
          from: ['Address Line 1', 'Street Address', 'Address Line 1 - Home'],
        },
        { to: 'address_city', from: ['City', 'City - Home'] },
        { to: 'address_state', from: ['State/Province', 'State', 'State/Province - Home'] },
        { to: 'address_postal', from: ['Zip/Postal Code', 'Postal Code', 'Zip'] },
        { to: 'address_country', from: ['Country', 'Country - Home'] },
        { to: 'tags', from: ['Tags'] },
        {
          to: 'consent_email',
          from: ['Permission to Send', 'Email Permission Status', 'Confirmation Status'],
          transforms: [
            {
              kind: 'enum',
              values: {
                explicit: 'true',
                implicit: 'true',
                confirmed: 'true',
                unconfirmed: 'false',
                'pending confirmation': 'false',
                pending_confirmation: 'false',
                'temp hold': 'false',
                temp_hold: 'false',
                'not set': 'false',
                not_set: 'false',
                unsubscribed: 'false',
                'opted out': 'false',
              },
            },
            { kind: 'boolean' },
          ],
        },
        {
          to: 'source_updated_at',
          from: ['Updated At', 'Last Updated', 'Date Updated'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
  ],
  knownGaps: [
    'List membership is left in the residue rather than folded into tags. A contact on three lists is not the same thing as a contact with three labels, and collapsing them loses which list a person may actually be mailed on.',
    'Like Mailchimp, roles is left empty. A Constant Contact subscriber is a subscriber, and the canonical role set has no value for that.',
    'Only one phone number survives, in the order mobile, then cell, then generic, then home. The others stay in the residue.',
    'Constant Contact permission values differ between the v2 and v3 exports. Both spellings are mapped where known, and an unrecognised value leaves consent_email empty rather than assuming consent.',
  ],
};

export const CONSTANT_CONTACT_CAMPAIGN_RESULTS: ConnectorProfile = {
  connector: 'constantcontact',
  exportName: 'Campaign results export',
  signature: ['Campaign Name', 'Sends', 'Opt-outs'],
  objects: [
    {
      object: 'campaign',
      externalIdFrom: ['Campaign ID', 'Email ID'],
      fields: [
        { to: 'name', from: ['Campaign Name', 'Email Name', 'Name'] },
        {
          to: 'started_at',
          from: ['Date Sent', 'Sent Date', 'Send Date'],
          transforms: [{ kind: 'date' }],
        },
      ],
    },
    {
      object: 'engagement',
      externalIdFrom: ['Campaign ID', 'Email ID'],
      fields: [
        {
          to: 'occurred_at',
          from: ['Date Sent', 'Sent Date', 'Send Date'],
          transforms: [{ kind: 'date' }],
        },
        { to: 'channel', from: [], default: 'email' },
        { to: 'direction', from: [], default: 'outbound' },
        { to: 'subject', from: ['Email Subject', 'Subject', 'Subject Line'] },
      ],
    },
  ],
  knownGaps: [
    'One row per campaign, so one engagement for the send rather than one per recipient. Sends, opens, clicks, bounces, opt-outs and spam reports are aggregates and stay verbatim in the residue.',
    'Constant Contact reports the opt-out count on the campaign but not who opted out, so an import cannot suppress those people. Their consent state comes from the contacts export instead.',
    'Per-contact click and open detail lives in a separate contact activity report, which is not profiled yet.',
  ],
};
