/**
 * Client handlers for the campaign edit tools Phil stages (cell PHIL-EDIT-CAMPAIGNS).
 *
 *   campaign-update        edit a campaign's plain fields
 *   campaign-archive       set one campaign's status to archived (nothing deleted)
 *   campaign-need-add      add one need (line item) to a campaign
 *   campaign-need-update   edit one need's plain fields
 *
 * Every handler:
 *   1. refuses unless the payload carries `executeImmediately === true`, which
 *      `assistantActions.execute` strips from untrusted payloads and only
 *      `executeWorkItem` sets, after the server approve gate. Nothing runs before
 *      a person approves.
 *   2. reads the record scoped to the caller's org (another org's record is "not
 *      found"), and for an edit refuses a stale stored "from" before writing.
 *   3. writes scoped to id AND org, and reports a write RLS filtered to zero rows.
 *
 * Archive, never delete. No `any`, no em dashes.
 */

import type { AssistantActionHandler, AssistantActionResult } from '../../../assistantActionsTypes';
import {
  insertNeed,
  readOwnRow,
  updateOwnRow,
  type CampaignTable,
  type Row,
} from './campaignEditStore';
import {
  NEEDS_APPROVAL,
  collectPatch,
  countField,
  dateField,
  idArg,
  isApproved,
  moneyField,
  staleRefusalFor,
  textField,
} from './campaignEditPayload';

function refuse(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

const NOT_FOUND = {
  campaigns: 'That campaign could not be found in your workspace. Nothing was changed.',
  campaign_needs: 'That campaign need could not be found in your workspace. Nothing was changed.',
} as const;

const NOT_WRITTEN =
  'The change was not saved. You may not have permission to edit campaigns. Nothing was changed.';

/**
 * The shared approved-edit path: read the org-scoped row, refuse a stale "from",
 * then write the patch scoped to id and org.
 */
async function applyEdit(
  table: CampaignTable,
  id: string,
  nonprofitId: string,
  payload: Row,
  patch: Row,
  check?: (live: Row) => string | null,
): Promise<{ ok: true; live: Row } | { ok: false; result: AssistantActionResult }> {
  const read = await readOwnRow(table, id, nonprofitId);
  if (read.error) return { ok: false, result: refuse(`Could not load it: ${read.error}`) };
  if (!read.row) return { ok: false, result: refuse(NOT_FOUND[table]) };
  const stale = staleRefusalFor(payload, read.row);
  if (stale) return { ok: false, result: refuse(stale) };
  const invalid = check?.(read.row) ?? null;
  if (invalid) return { ok: false, result: refuse(invalid) };
  const write = await updateOwnRow(table, id, nonprofitId, patch);
  if (write.error) return { ok: false, result: refuse(`Could not save it: ${write.error}`) };
  if (!write.row) return { ok: false, result: refuse(NOT_WRITTEN) };
  return { ok: true, live: read.row };
}

function datesInOrder(patch: Row, live: Row): string | null {
  const start = 'start_date' in patch ? patch.start_date : live.start_date;
  const end = 'end_date' in patch ? patch.end_date : live.end_date;
  if (typeof start === 'string' && typeof end === 'string' && end < start) {
    return 'The end date cannot be before the start date. Nothing was changed.';
  }
  return null;
}

const campaignUpdate: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return refuse(NEEDS_APPROVAL);
  const campaignId = idArg(payload, 'campaign_id');
  if (!campaignId) return refuse('Which campaign? A campaign id is required.');
  const { patch, error } = collectPatch([
    ['name', textField(payload, 'name', 'Campaign name', true)],
    ['goal', moneyField(payload, 'goal', 'The goal')],
    ['start_date', dateField(payload, 'start_date', 'The start date')],
    ['end_date', dateField(payload, 'end_date', 'The end date')],
    ['description', textField(payload, 'description', 'Description')],
    ['target_audience', textField(payload, 'target_audience', 'Audience')],
    ['impact_statement', textField(payload, 'impact_statement', 'Impact statement')],
  ]);
  if (error) return refuse(`${error} Nothing was changed.`);
  if (Object.keys(patch).length === 0) return refuse('There was nothing to change.');
  const out = await applyEdit('campaigns', campaignId, nonprofitId, payload, patch, (live) =>
    datesInOrder(patch, live),
  );
  if ('result' in out) return out.result;
  const name = typeof patch.name === 'string' ? patch.name : String(out.live.name ?? 'Campaign');
  return {
    success: true,
    data: { campaignId, changed: Object.keys(patch) },
    message: `**${name}** updated.`,
  };
};

const campaignArchive: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return refuse(NEEDS_APPROVAL);
  const campaignId = idArg(payload, 'campaign_id');
  if (!campaignId) return refuse('Which campaign? A campaign id is required.');
  const out = await applyEdit('campaigns', campaignId, nonprofitId, payload, {
    status: 'archived',
  });
  if ('result' in out) return out.result;
  return {
    success: true,
    data: { campaignId, status: 'archived' },
    message: `**${String(out.live.name ?? 'Campaign')}** archived. Its gifts and needs are kept.`,
  };
};

const campaignNeedAdd: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return refuse(NEEDS_APPROVAL);
  const campaignId = idArg(payload, 'campaign_id');
  if (!campaignId) return refuse('Which campaign? A campaign id is required.');
  const { patch, error } = collectPatch([
    ['item_name', textField(payload, 'item_name', 'The need', true)],
    ['item_unit_cost', moneyField(payload, 'item_unit_cost', 'The cost per unit')],
    ['quantity_needed', countField(payload, 'quantity_needed', 'The quantity')],
    ['description', textField(payload, 'description', 'Description')],
  ]);
  if (error) return refuse(`${error} Nothing was changed.`);
  if (!patch.item_name || patch.item_unit_cost === undefined || !patch.quantity_needed) {
    return refuse('A need takes a name, a cost per unit and a quantity. Nothing was changed.');
  }
  const campaign = await readOwnRow('campaigns', campaignId, nonprofitId);
  if (campaign.error) return refuse(`Could not load the campaign: ${campaign.error}`);
  if (!campaign.row) return refuse(NOT_FOUND.campaigns);
  const write = await insertNeed({ ...patch, campaign_id: campaignId, nonprofit_id: nonprofitId });
  if (write.error) return refuse(`Could not save the need: ${write.error}`);
  if (!write.row) return refuse(NOT_WRITTEN);
  return {
    success: true,
    data: { campaignId, needId: write.row.id ?? null },
    message: `Added **${String(patch.item_name)}** to **${String(campaign.row.name ?? 'the campaign')}**.`,
  };
};

const campaignNeedUpdate: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return refuse(NEEDS_APPROVAL);
  const needId = idArg(payload, 'need_id');
  if (!needId) return refuse('Which need? A need id is required.');
  const { patch, error } = collectPatch([
    ['item_name', textField(payload, 'item_name', 'The need', true)],
    ['item_unit_cost', moneyField(payload, 'item_unit_cost', 'The cost per unit')],
    ['quantity_needed', countField(payload, 'quantity_needed', 'The quantity')],
    ['description', textField(payload, 'description', 'Description')],
  ]);
  if (error) return refuse(`${error} Nothing was changed.`);
  if (Object.keys(patch).length === 0) return refuse('There was nothing to change.');
  const out = await applyEdit('campaign_needs', needId, nonprofitId, payload, patch);
  if ('result' in out) return out.result;
  const name = typeof patch.item_name === 'string' ? patch.item_name : out.live.item_name;
  return {
    success: true,
    data: { needId, changed: Object.keys(patch) },
    message: `**${String(name ?? 'Need')}** updated.`,
  };
};

export const campaignEditHandlers: Record<string, AssistantActionHandler> = {
  'campaign-update': campaignUpdate,
  'campaign-archive': campaignArchive,
  'campaign-need-add': campaignNeedAdd,
  'campaign-need-update': campaignNeedUpdate,
};
