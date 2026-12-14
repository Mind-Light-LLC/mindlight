/**
 * Phil tool declarations: Campaigns. One `PhilToolDecl` per tool; see `types.ts`.
 * Edit tools carry a `change` spec (the from -> to card and its tenant-scoped
 * current-value read) and their surface write. The four campaign edit tools are
 * client-executed (`assistant_action`): the write runs in the workspace after a
 * person approves the card (see `campaigns/capabilities.ts`).
 * No `any`, no em dashes.
 */

import type { ChangeScalar } from '../../world-model/registry/staleCheck.ts';
import {
  card,
  shownOrHidden,
  type PhilToolDecl,
  type PhilToolGateGrant,
  type PhilToolSurfaceWrite,
} from './types.ts';
import {
  campaignArchive,
  campaignNeedAdd,
  campaignNeedUpdate,
  campaignUpdate,
} from './campaigns/capabilities.ts';

function plainText(value: ChangeScalar): string {
  if (value === null || value === '') return 'Not set';
  return String(value);
}

function dollars(value: ChangeScalar): string {
  const n = typeof value === 'number' ? value : Number(value);
  if (value === null || value === '' || !Number.isFinite(n)) return 'Not set';
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function count(value: ChangeScalar): string {
  const n = typeof value === 'number' ? value : Number(value);
  return value === null || !Number.isFinite(n) ? 'Not set' : n.toLocaleString('en-US');
}

function campaignStatus(value: ChangeScalar): string {
  if (value === null || value === '') return 'Draft';
  const text = String(value);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const CAMPAIGN_SURFACE: PhilToolSurfaceWrite = {
  surfaceId: 'campaigns',
  level: 'approve',
  executor: 'assistant_action',
};

/**
 * Write gate grant (F3): the `campaigns` feature at the surface's own level.
 * Stage tiers follow live RLS: `campaigns` updates need the campaign manager
 * capability (tier 3, same as campaign-create); `campaign_needs` writes are
 * limited to founder, executive director, admin, development director or the
 * owner, so the need tools stage at tier 2 and never offer a card RLS refuses.
 */
const CAMPAIGN_GATE: PhilToolGateGrant = { feature: 'campaigns', level: 'approve' };

// prettier-ignore
export const CAMPAIGN_TOOLS: readonly PhilToolDecl[] = [
  { name: 'campaign-create', card: card('Create Fundraising Campaign', 'campaigns', 'programs', 'form'), pillars: ['campaigns'] },
  {
    name: 'set_campaign_map_visibility',
    card: card('Update Campaign Map Visibility', 'campaigns', 'discovery-map', 'form'),
    pillars: ['campaigns'],
    surface: { surfaceId: 'discovery-map:public-profile', level: 'confirm', executor: 'world_model' },
    change: {
      fields: [{ key: 'show_on_map', label: 'Campaign on the Discovery Map', format: shownOrHidden }],
      unchanged: 'The campaign itself stays the same.',
      current: { table: 'campaigns', idArg: 'campaign_id', columns: { show_on_map: 'show_on_map' } },
    },
  },
  {
    name: 'campaign-update',
    card: card('Edit Campaign', 'campaigns', 'programs', 'form'),
    pillars: ['campaigns'],
    surface: CAMPAIGN_SURFACE,
    stageTier: 3,
    pack: 'programs',
    gate: CAMPAIGN_GATE,
    keywords: ['goal', 'start date', 'end date', 'deadline', 'rename', 'description', 'audience', 'impact'],
    offered: true,
    capability: campaignUpdate,
    change: {
      fields: [
        { key: 'name', label: 'Campaign name', format: plainText },
        { key: 'goal', label: 'Fundraising goal', format: dollars },
        { key: 'start_date', label: 'Start date', format: plainText },
        { key: 'end_date', label: 'End date', format: plainText },
        { key: 'description', label: 'Description', format: plainText },
        { key: 'target_audience', label: 'Audience', format: plainText },
        { key: 'impact_statement', label: 'Impact statement', format: plainText },
      ],
      unchanged: 'Gifts, needs and everything else on the campaign stay the same.',
      current: {
        table: 'campaigns',
        idArg: 'campaign_id',
        columns: {
          name: 'name', goal: 'goal', start_date: 'start_date', end_date: 'end_date',
          description: 'description', target_audience: 'target_audience', impact_statement: 'impact_statement',
        },
      },
    },
  },
  {
    name: 'campaign-archive',
    card: card('Archive Campaign', 'campaigns', 'programs', 'form'),
    pillars: ['campaigns'],
    surface: CAMPAIGN_SURFACE,
    stageTier: 3,
    pack: 'programs',
    gate: CAMPAIGN_GATE,
    keywords: ['archive', 'retire', 'close out'],
    offered: true,
    capability: campaignArchive,
    change: {
      fields: [{ key: 'status', label: 'Campaign status', format: campaignStatus }],
      unchanged: 'Nothing is deleted. The campaign, its gifts and its needs are kept.',
      current: { table: 'campaigns', idArg: 'campaign_id', columns: { status: 'status' } },
    },
  },
  {
    name: 'campaign-need-add',
    card: card('Add Campaign Need', 'campaigns', 'programs', 'form'),
    pillars: ['campaigns'],
    surface: CAMPAIGN_SURFACE,
    stageTier: 2,
    pack: 'programs',
    gate: CAMPAIGN_GATE,
    keywords: ['need', 'line item', 'item', 'quantity', 'unit cost'],
    offered: true,
    capability: campaignNeedAdd,
  },
  {
    name: 'campaign-need-update',
    card: card('Edit Campaign Need', 'campaigns', 'programs', 'form'),
    pillars: ['campaigns'],
    surface: CAMPAIGN_SURFACE,
    stageTier: 2,
    pack: 'programs',
    gate: CAMPAIGN_GATE,
    keywords: ['need', 'quantity', 'unit cost', 'line item'],
    offered: true,
    capability: campaignNeedUpdate,
    change: {
      fields: [
        { key: 'item_name', label: 'Need', format: plainText },
        { key: 'item_unit_cost', label: 'Cost per unit', format: dollars },
        { key: 'quantity_needed', label: 'Quantity needed', format: count },
        { key: 'description', label: 'Description', format: plainText },
      ],
      unchanged: 'The campaign and its other needs stay the same.',
      current: {
        table: 'campaign_needs',
        idArg: 'need_id',
        columns: {
          item_name: 'item_name', item_unit_cost: 'item_unit_cost',
          quantity_needed: 'quantity_needed', description: 'description',
        },
      },
    },
  },
];
