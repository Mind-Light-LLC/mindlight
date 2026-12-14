/**
 * Donors area edit tools, part one: gifts, households, members, soft credits.
 *
 * Each record type a person can change by hand on the Donors page gets one
 * create tool (no "from", nothing existed) and one edit tool (a "from -> to"
 * card read from the record, scoped to the caller's org). Archive replaces
 * delete: an edit tool sets `archived`, which the handler writes as
 * `deleted_at`, the soft-delete column every list read already filters.
 *
 * Executed on the client after approval (`executor: 'assistant_action'`); the
 * Edge capability only stages. Verified against the live schema on 2026-11-25
 * (`.claude/plans/2026-11-25-phil-edit-donors/schema-attestation.md`).
 *
 * Pure data. No `any`, no em dashes.
 */

import { card, type PhilToolDecl } from '../types.ts';
import {
  CREDIT_REASONS,
  MEMBER_ROLES,
  activeOrArchived,
  creditReason,
  donorWrite,
  idParam,
  memberRole,
  money,
  textOrNotSet,
  thankedOrNot,
} from './kit.ts';

const DONOR_KEY = {
  type: 'string' as const,
  description:
    'The donor key from a donor read: the lowercased email, else "name:<lowercased name>".',
};
const ARCHIVED = {
  type: 'boolean' as const,
  description: 'true to archive it (it leaves the lists but stays on record). Nothing is deleted.',
};

const updateGift = donorWrite(
  'update_donor_gift',
  'Use when the user asks to change the fund a recorded gift is designated to, or to mark a ' +
    'gift as thanked ("put the Lee gift in the building fund", "mark Maria\'s gift as thanked"). ' +
    'Stages an edit for approval; it never sends a thank-you message. Needs the gift id from a ' +
    'gift read. Give only the values that change.',
  {
    donation_id: idParam(
      'gift (donations row)',
      'From list_recent_donations or list_unthanked_gifts.',
    ),
    fund: { type: 'string', description: 'The fund the gift should be designated to.' },
    thanked: {
      type: 'boolean',
      description: 'true to mark the gift as thanked. Only true is accepted.',
    },
  },
  ['donation_id'],
  ['gifts', 'edit'],
);

const createHousehold = donorWrite(
  'create_donor_household',
  'Use when the user asks to group donors into a household so they are thanked once ' +
    '("make a household for the Riveras"). Stages a new household for approval. Add members ' +
    'afterwards with add_household_member.',
  {
    name: { type: 'string', description: 'Household name, for example "The Rivera household".' },
    primary_donor_key: {
      ...DONOR_KEY,
      description: `Optional salutation target. ${DONOR_KEY.description}`,
    },
  },
  ['name'],
  ['households', 'create'],
);

const updateHousehold = donorWrite(
  'update_donor_household',
  'Use when the user asks to rename a donor household, change who it is addressed to, or ' +
    'archive it. Stages an edit for approval. Needs the household id from a household read.',
  {
    household_id: idParam('household', 'From a donor household read.'),
    name: { type: 'string', description: 'New household name.' },
    primary_donor_key: DONOR_KEY,
    archived: ARCHIVED,
  },
  ['household_id'],
  ['households', 'edit'],
);

const addMember = donorWrite(
  'add_household_member',
  'Use when the user asks to add a donor to an existing household ("add Ana to the Rivera ' +
    'household"). Stages the membership for approval. Needs the household id and donor key.',
  {
    household_id: idParam('household', 'From a donor household read.'),
    donor_key: DONOR_KEY,
    member_role: {
      type: 'string',
      enum: MEMBER_ROLES,
      description: 'primary, spouse, or member. Defaults to member.',
    },
  },
  ['household_id', 'donor_key'],
  ['households', 'create'],
);

const updateMember = donorWrite(
  'update_household_member',
  "Use when the user asks to change a household member's role or take them out of the " +
    'household (archive). Stages an edit for approval. Needs the membership id.',
  {
    member_id: idParam('household membership', 'From a donor household read.'),
    member_role: { type: 'string', enum: MEMBER_ROLES, description: 'primary, spouse, or member.' },
    archived: ARCHIVED,
  },
  ['member_id'],
  ['households', 'edit'],
);

const addSoftCredit = donorWrite(
  'add_soft_credit',
  'Use when the user asks to give a person relationship credit for a gift someone else paid ' +
    '("soft credit Jo for the matching gift"). Stages it for approval. It never changes the ' +
    'gift itself or any total. Needs the gift id and the credited donor key.',
  {
    donation_id: idParam('gift (donations row)', 'From list_recent_donations.'),
    donor_key: DONOR_KEY,
    amount: {
      type: 'number',
      minimum: 0,
      maximum: 100000000,
      description: 'Credited amount. Omit to credit the whole gift.',
    },
    credit_reason: {
      type: 'string',
      enum: CREDIT_REASONS,
      description: 'Why they get credit. Defaults to other.',
    },
  },
  ['donation_id', 'donor_key'],
  ['soft-credits', 'create'],
);

const updateSoftCredit = donorWrite(
  'update_soft_credit',
  'Use when the user asks to change a soft credit amount or reason, or to archive a soft ' +
    'credit. Stages an edit for approval. Needs the soft credit id.',
  {
    soft_credit_id: idParam('soft credit', 'From a soft credit read.'),
    amount: { type: 'number', minimum: 0, maximum: 100000000, description: 'New credited amount.' },
    credit_reason: { type: 'string', enum: CREDIT_REASONS, description: 'New reason.' },
    archived: ARCHIVED,
  },
  ['soft_credit_id'],
  ['soft-credits', 'edit'],
);

const DIRECTORY = 'donors:directory';

// prettier-ignore
export const GIFT_HOUSEHOLD_TOOLS: readonly PhilToolDecl[] = [
  {
    name: 'update_donor_gift',
    card: card('Update Gift', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: false, // money record: unoffered until Dishant reviews it (2026-11-26)
    capability: updateGift,
    surface: { surfaceId: DIRECTORY, level: 'confirm', executor: 'assistant_action' },
    stageTier: 2,
    gate: { feature: 'financials', level: 'confirm' },
    keywords: ['thanked', 'thank-you', 'fund', 'designation'],
    change: {
      fields: [
        { key: 'fund', label: 'Fund', format: textOrNotSet },
        { key: 'thanked', label: 'Thank-you', format: thankedOrNot },
      ],
      unchanged: 'The amount, date and donor of the gift stay the same.',
      current: { table: 'donations', idArg: 'donation_id', columns: { fund: 'fund', thanked: 'thanked_at' } },
    },
  },
  {
    name: 'create_donor_household',
    card: card('Create Donor Household', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true, // reviewed non-money donor tool (Dishant, 2026-11-26)
    capability: createHousehold,
    surface: { surfaceId: DIRECTORY, level: 'approve', executor: 'assistant_action' },
    stageTier: 4,
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['household', 'group', 'make a household'],
  },
  {
    name: 'update_donor_household',
    card: card('Update Donor Household', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true, // reviewed non-money donor tool (Dishant, 2026-11-26)
    capability: updateHousehold,
    surface: { surfaceId: DIRECTORY, level: 'approve', executor: 'assistant_action' },
    stageTier: 4,
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['household', 'rename', 'archive', 'addressed to'],
    change: {
      fields: [
        { key: 'name', label: 'Household name', format: textOrNotSet },
        { key: 'primary_donor_key', label: 'Addressed to', format: textOrNotSet },
        { key: 'archived', label: 'Status', format: activeOrArchived },
      ],
      unchanged: 'The members and their gifts stay the same.',
      current: { table: 'donor_households', idArg: 'household_id', columns: { name: 'name', primary_donor_key: 'primary_donor_key', archived: 'deleted_at' } },
    },
  },
  {
    name: 'add_household_member',
    card: card('Add Household Member', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true,
    capability: addMember,
    surface: { surfaceId: DIRECTORY, level: 'approve', executor: 'assistant_action' },
    stageTier: 4,
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['household', 'member', 'spouse', 'put'],
  },
  {
    name: 'update_household_member',
    card: card('Update Household Member', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true,
    capability: updateMember,
    surface: { surfaceId: DIRECTORY, level: 'approve', executor: 'assistant_action' },
    stageTier: 4,
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['household', 'member', 'role', 'primary', 'take', 'out of'],
    change: {
      fields: [
        { key: 'member_role', label: 'Role in the household', format: memberRole },
        { key: 'archived', label: 'Membership', format: activeOrArchived },
      ],
      unchanged: "The donor's own record and gifts stay the same.",
      current: { table: 'donor_household_members', idArg: 'member_id', columns: { member_role: 'member_role', archived: 'deleted_at' } },
    },
  },
  {
    name: 'add_soft_credit',
    card: card('Add Soft Credit', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: false, // money record: unoffered until Dishant reviews it (2026-11-26)
    capability: addSoftCredit,
    surface: { surfaceId: DIRECTORY, level: 'confirm', executor: 'assistant_action' },
    stageTier: 2,
    gate: { feature: 'financials', level: 'confirm' },
    keywords: ['soft credit', 'credit', 'matching gift'],
  },
  {
    name: 'update_soft_credit',
    card: card('Update Soft Credit', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: false, // money record: unoffered until Dishant reviews it (2026-11-26)
    capability: updateSoftCredit,
    surface: { surfaceId: DIRECTORY, level: 'confirm', executor: 'assistant_action' },
    stageTier: 2,
    gate: { feature: 'financials', level: 'confirm' },
    keywords: ['soft credit', 'credit', 'archive'],
    change: {
      fields: [
        { key: 'amount', label: 'Credited amount', format: money },
        { key: 'credit_reason', label: 'Reason', format: creditReason },
        { key: 'archived', label: 'Status', format: activeOrArchived },
      ],
      unchanged: 'The gift itself and every total stay the same.',
      current: { table: 'donation_soft_credits', idArg: 'soft_credit_id', columns: { amount: 'amount', credit_reason: 'credit_reason', archived: 'deleted_at' } },
    },
  },
];
