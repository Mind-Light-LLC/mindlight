/**
 * Donors area edit tools, part two: pledges, automation rules, stewardship log.
 *
 * Pledges: create (with an even schedule the card shows before approval),
 * record what was received on one installment, cancel. Recording a received
 * installment writes a record of money that already arrived; it never moves
 * money. Cancelling archives the pledge and its schedule (`deleted_at`), the
 * same soft delete the Pledges page uses.
 *
 * Automation rules: switch one on or off. Interactions and follow-ups: log a
 * conversation or create a follow-up task. None of these tools sends email or
 * SMS; a follow-up is a task for a person, nothing more.
 *
 * Executed on the client after approval (`executor: 'assistant_action'`).
 * Verified against the live schema on 2026-11-25. Pure data. No `any`, no em
 * dashes.
 */

import { card, type PhilToolDecl } from '../types.ts';
import { INTERACTION_KINDS, donorWrite, idParam, money, onOrOff, pledgeStatus } from './kit.ts';

const DONOR_KEY = {
  type: 'string' as const,
  description:
    'The donor key from a donor read: the lowercased email, else "name:<lowercased name>".',
};

const createPledge = donorWrite(
  'create_donor_pledge',
  'Use when the user asks to record a donor promise to give over time ("Sam pledged $1,200 ' +
    'over 12 months"). Stages the pledge and an even installment schedule for approval. It ' +
    'records a promise; it never charges anyone.',
  {
    donor_name: { type: 'string', description: 'Who made the promise, as they should appear.' },
    total_amount: {
      type: 'number',
      minimum: 1,
      maximum: 100000000,
      description: 'Total promised, in dollars.',
    },
    promised_at: {
      type: 'string',
      description: 'Date the promise was made, YYYY-MM-DD. Defaults to today.',
    },
    first_due_date: {
      type: 'string',
      description: 'First installment due date, YYYY-MM-DD. Defaults to promised_at.',
    },
    installment_count: {
      type: 'integer',
      minimum: 1,
      maximum: 60,
      description: 'How many installments. Defaults to 1.',
    },
    frequency: {
      type: 'string',
      enum: ['monthly', 'quarterly', 'yearly'],
      description: 'Spacing between installments. Defaults to monthly.',
    },
    fund: { type: 'string', description: 'Optional fund the pledge supports.' },
    campaign: { type: 'string', description: 'Optional campaign name.' },
  },
  ['donor_name', 'total_amount'],
  ['pledges', 'create'],
);

const recordInstallment = donorWrite(
  'record_pledge_installment',
  'Use when the user says a pledge installment came in ("Sam\'s March installment arrived, ' +
    '$100"). Stages the received amount on that installment for approval; the pledge total ' +
    'and status roll up after. It records money already received; it never charges anyone. ' +
    'Needs the installment id from a pledge read.',
  {
    installment_id: idParam('pledge installment', 'From a pledge read with its schedule.'),
    received_amount: {
      type: 'number',
      minimum: 0,
      maximum: 100000000,
      description: 'Total received on this installment, in dollars.',
    },
    received_on: { type: 'string', description: 'Date received, YYYY-MM-DD. Defaults to today.' },
  },
  ['installment_id', 'received_amount'],
  ['pledges', 'edit'],
);

const cancelPledge = donorWrite(
  'cancel_donor_pledge',
  'Use when the user asks to cancel a pledge ("cancel the Hernandez pledge"). Stages the ' +
    'cancellation for approval. The pledge and its schedule are archived, never deleted, so ' +
    'what was received stays on record. Needs the pledge id.',
  {
    pledge_id: idParam('pledge', 'From a pledge read.'),
    status: { type: 'string', enum: ['cancelled'], description: 'Always "cancelled".' },
  },
  ['pledge_id', 'status'],
  ['pledges', 'edit'],
);

const setAutomation = donorWrite(
  'set_donor_automation_active',
  'Use when the user asks to turn a donor automation rule on or off ("pause the gone-quiet ' +
    'rule", "turn the first-gift rule back on"). Stages the switch for approval. Needs the ' +
    'rule id from a donor automation read.',
  {
    rule_id: idParam('donor automation rule', 'From a donor automation read.'),
    is_active: { type: 'boolean', description: 'true to turn it on, false to turn it off.' },
  },
  ['rule_id', 'is_active'],
  ['automations', 'edit'],
);

const logInteraction = donorWrite(
  'log_donor_interaction',
  'Use when the user asks to log a conversation or touchpoint with a donor ("note that I ' +
    'called Maria today about the gala"). Stages the log entry for approval. It records what ' +
    'happened; it never sends anything.',
  {
    donor_key: DONOR_KEY,
    kind: {
      type: 'string',
      enum: INTERACTION_KINDS,
      description: 'note, call, meeting, email, letter, or event. Defaults to note.',
    },
    subject: { type: 'string', description: 'One line summary.' },
    body: { type: 'string', description: 'What was said or agreed.' },
    occurred_at: { type: 'string', description: 'When it happened, ISO 8601. Defaults to now.' },
  },
  ['donor_key', 'subject'],
  ['interactions', 'create'],
);

const createFollowUp = donorWrite(
  'create_donor_follow_up',
  'Use when the user asks to be reminded to follow up with a donor ("remind me to call Tom ' +
    'next Friday"). Stages a follow-up task for the person asking, for approval. It creates ' +
    'a task only; it never sends email or SMS.',
  {
    donor_key: DONOR_KEY,
    donor_label: { type: 'string', description: 'The donor name as people know it.' },
    title: { type: 'string', description: 'Short task title.' },
    body: { type: 'string', description: 'Optional detail.' },
    due_date: { type: 'string', description: 'Optional due date, YYYY-MM-DD.' },
    priority: {
      type: 'string',
      enum: ['low', 'medium', 'high'],
      description: 'Defaults to medium.',
    },
  },
  ['donor_key', 'title'],
  ['follow-ups', 'create'],
);

// prettier-ignore
export const PLEDGE_STEWARDSHIP_TOOLS: readonly PhilToolDecl[] = [
  {
    name: 'create_donor_pledge',
    card: card('Record Pledge', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true, // reviewed stage-only pledge promise intake; never charges anyone
    capability: createPledge,
    surface: { surfaceId: 'donors:directory', level: 'confirm', executor: 'assistant_action' },
    stageTier: 2,
    gate: { feature: 'financials', level: 'confirm' },
    keywords: ['pledge', 'promise', 'months', 'quarterly', 'record', 'pledge agreement'],
  },
  {
    name: 'record_pledge_installment',
    card: card('Record Pledge Installment', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: false, // money record: unoffered until Dishant reviews it (2026-11-26)
    capability: recordInstallment,
    surface: { surfaceId: 'donors:directory', level: 'confirm', executor: 'assistant_action' },
    stageTier: 2,
    gate: { feature: 'financials', level: 'confirm' },
    keywords: ['installment', 'came in', 'arrived', 'received'],
    change: {
      fields: [{ key: 'received_amount', label: 'Received on this installment', format: money }],
      unchanged: 'The pledge total and the other installments stay the same.',
      current: { table: 'pledge_installments', idArg: 'installment_id', columns: { received_amount: 'received_amount' } },
    },
  },
  {
    name: 'cancel_donor_pledge',
    card: card('Cancel Pledge', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: false, // money record: unoffered until Dishant reviews it (2026-11-26)
    capability: cancelPledge,
    surface: { surfaceId: 'donors:directory', level: 'confirm', executor: 'assistant_action' },
    stageTier: 2,
    gate: { feature: 'financials', level: 'confirm' },
    keywords: ['cancel', 'pledge', 'is off'],
    change: {
      fields: [{ key: 'status', label: 'Pledge status', format: pledgeStatus }],
      unchanged: 'What was already received stays on record.',
      current: { table: 'pledges', idArg: 'pledge_id', columns: { status: 'status' } },
    },
  },
  {
    name: 'set_donor_automation_active',
    card: card('Switch Donor Automation', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true, // reviewed non-money donor tool (Dishant, 2026-11-26)
    capability: setAutomation,
    surface: { surfaceId: 'donors:today', level: 'approve', executor: 'assistant_action' },
    stageTier: 4,
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['automation', 'rule', 'pause', 'turn on', 'turn off', 'back on'],
    change: {
      fields: [{ key: 'is_active', label: 'Rule', format: onOrOff }],
      unchanged: 'What the rule watches for and what it does stay the same.',
      current: { table: 'donor_automation_rules', idArg: 'rule_id', columns: { is_active: 'is_active' } },
    },
  },
  {
    name: 'log_donor_interaction',
    card: card('Log Donor Interaction', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true, // reviewed non-money donor tool (Dishant, 2026-11-26)
    capability: logInteraction,
    surface: { surfaceId: 'donors:activity', level: 'approve', executor: 'assistant_action' },
    stageTier: 4,
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['log', 'called', 'meeting', 'note', 'interaction'],
  },
  {
    name: 'create_donor_follow_up',
    card: card('Create Donor Follow-Up', 'donors', 'donors', 'form'),
    pillars: ['donors'],
    offered: true, // reviewed non-money donor tool (Dishant, 2026-11-26)
    capability: createFollowUp,
    surface: { surfaceId: 'donors:today', level: 'approve', executor: 'assistant_action' },
    stageTier: 4,
    gate: { feature: 'financials', level: 'approve' },
    keywords: ['follow-up', 'follow up', 'remind', 'reminder'],
  },
];
