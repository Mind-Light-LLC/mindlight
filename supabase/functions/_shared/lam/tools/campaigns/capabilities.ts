/**
 * Campaigns area edit capabilities (cell PHIL-EDIT-CAMPAIGNS, 2026-11-25).
 *
 *   campaign-update        edit a campaign's plain fields (name, goal, dates, text)
 *   campaign-archive       move one campaign out of the active list (status archived)
 *   campaign-need-add      add one line item ("need") to a campaign
 *   campaign-need-update   edit one existing need's plain fields
 *
 * STAGING ONLY on the Edge. Each handler is a fail-closed stub: the loop stages a
 * `commits_on_approve` action and never calls it, and anything that does invoke
 * it is refused. The real, tenant-scoped write runs in the client handlers
 * (`src/api/domains/assistantActions/handlers/campaignEdits/`) after a person
 * approves the card, and refuses a stale "from" value.
 *
 * Columns verified live 2026-11-25 (see this cell's schema-attestation.md).
 * `campaign_needs` has no archive or status column, so a need cannot be removed
 * by archiving and no such tool is declared. Archiving a campaign writes
 * `status = 'archived'` only: `campaigns` has no `archived_at` column.
 *
 * Domain facts only (no model facts). No `any`, no em dashes.
 */

import type { Capability, CapabilityHandler } from '../../../world-model/registry/types.ts';

const stagedOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This change is staged for approval only. It runs in the workspace after a ' +
      'person approves it; it is not executable from the Edge capability path.',
  });

const DATE = 'Calendar date as YYYY-MM-DD.';

export const campaignUpdate: Capability = {
  name: 'campaign-update',
  description:
    'Use when a workspace user asks to change an EXISTING campaign: rename it, change ' +
    'its fundraising goal, move its start or end date, or rewrite its description, ' +
    'audience or impact statement ("raise the spring appeal goal to $40,000", "push the ' +
    'campaign end date to June 30"). Send the campaign id and ONLY the fields that ' +
    'change. Stages a from-to change for approval; nothing is written until a person ' +
    'approves. Do NOT use it to create a campaign (campaign-create), archive one ' +
    '(campaign-archive) or show it on the map (set_campaign_map_visibility).',
  access: 'write',
  scope: 'workspace',
  domain: 'campaigns',
  input: {
    type: 'object',
    properties: {
      campaign_id: { type: 'string', description: 'The id of the campaign to change.' },
      name: { type: 'string', description: 'New campaign name.' },
      goal: { type: 'number', minimum: 0, description: 'New fundraising goal in dollars.' },
      start_date: { type: 'string', description: `New start date. ${DATE}` },
      end_date: { type: 'string', description: `New end date. ${DATE}` },
      description: { type: 'string', description: 'New campaign description.' },
      target_audience: { type: 'string', description: 'Who the campaign is aimed at.' },
      impact_statement: { type: 'string', description: 'What the money will do.' },
    },
    required: ['campaign_id'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a campaign edit was staged for approval.',
    fields: { staged: { type: 'boolean' }, campaignId: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['campaigns', 'edit', 'client-bridge'],
};

export const campaignArchive: Capability = {
  name: 'campaign-archive',
  description:
    'Use when a workspace user asks to archive, retire or close out ONE campaign so it ' +
    'leaves the active campaign list ("archive last year\'s gala campaign"). Archiving ' +
    'keeps the campaign and its gifts; nothing is deleted. Send the campaign id and ' +
    'status "archived". Stages for approval. Do NOT use it to edit fields (campaign-update).',
  access: 'write',
  scope: 'workspace',
  domain: 'campaigns',
  input: {
    type: 'object',
    properties: {
      campaign_id: { type: 'string', description: 'The id of the campaign to archive.' },
      status: { type: 'string', enum: ['archived'], description: 'Always "archived".' },
    },
    required: ['campaign_id', 'status'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that archiving the campaign was staged for approval.',
    fields: { staged: { type: 'boolean' }, campaignId: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['campaigns', 'archive', 'client-bridge'],
};

const NEED_FIELDS = {
  item_name: { type: 'string', description: 'What the money buys, e.g. "Winter coat".' },
  item_unit_cost: { type: 'number', minimum: 0, description: 'Cost of one unit in dollars.' },
  quantity_needed: { type: 'integer', minimum: 1, description: 'How many units are needed.' },
  description: { type: 'string', description: 'One or two lines about this need.' },
} as const;

export const campaignNeedAdd: Capability = {
  name: 'campaign-need-add',
  description:
    'Use when a workspace user asks to add a new need (a line item of what the money ' +
    'buys) to an EXISTING campaign ("add 40 backpacks at $25 each to the school drive"). ' +
    'Send the campaign id, item name, unit cost and quantity. Stages for approval. Do ' +
    'NOT use it to change a need that already exists (campaign-need-update).',
  access: 'write',
  scope: 'workspace',
  domain: 'campaigns',
  input: {
    type: 'object',
    properties: {
      campaign_id: { type: 'string', description: 'The id of the campaign to add to.' },
      ...NEED_FIELDS,
    },
    required: ['campaign_id', 'item_name', 'item_unit_cost', 'quantity_needed'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a new campaign need was staged for approval.',
    fields: { staged: { type: 'boolean' }, campaignId: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['campaigns', 'create', 'client-bridge'],
};

export const campaignNeedUpdate: Capability = {
  name: 'campaign-need-update',
  description:
    'Use when a workspace user asks to change an EXISTING campaign need: its name, unit ' +
    'cost, quantity or description ("we need 60 backpacks now, not 40"). Send the need id ' +
    'and ONLY the fields that change. Stages a from-to change for approval. Do NOT use ' +
    'it to add a need (campaign-need-add).',
  access: 'write',
  scope: 'workspace',
  domain: 'campaigns',
  input: {
    type: 'object',
    properties: {
      need_id: { type: 'string', description: 'The id of the campaign need to change.' },
      ...NEED_FIELDS,
    },
    required: ['need_id'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a campaign need edit was staged for approval.',
    fields: { staged: { type: 'boolean' }, needId: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['campaigns', 'edit', 'client-bridge'],
};
