/**
 * Approved Phil edits to the auction catalog (area cell
 * PHIL-EDIT-EVENTS-VOLUNTEERS): add a Draft lot, edit a lot, or archive it by
 * setting `deleted_at`, each its own tool with its own approval card (the same soft delete the Auction page uses; never a hard
 * delete). Writes only after approval and only inside the caller's
 * organization; an edit is refused when the lot moved after Phil proposed it.
 * Columns and CHECK vocabularies verified live in the cell's schema attestation.
 *
 * No `any`. No em dashes.
 */

import type {
  AssistantActionHandler,
  AssistantActionPayload,
} from '../../../assistantActionsTypes';
import {
  isApprovedRun,
  NOT_APPROVED,
  refuse,
  rowClient,
  runTenantEdit,
  textArg,
} from './tenantEdit';

/** `event_auction_items_status_check`, minus Sold (a sale is recorded on the night). */
const EDIT_STATUSES = ['Draft', 'Active'];

type Row = Record<string, unknown>;

/** A dollar amount the CHECK constraints accept (>= 0), or undefined when absent, or null when invalid. */
function dollars(payload: AssistantActionPayload, key: string): number | undefined | null {
  if (!(key in payload) || payload[key] === undefined) return undefined;
  const value = payload[key];
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const auctionItemAdd: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApprovedRun(payload)) return NOT_APPROVED;
  const title = textArg(payload, 'title');
  if (!title || !nonprofitId) return refuse('I need a name for the auction item.');
  const value = dollars(payload, 'fair_market_value');
  const startingBid = dollars(payload, 'starting_bid');
  if (value === null || startingBid === null) return refuse('Amounts must be zero or more.');
  const eventId = textArg(payload, 'event_id');
  try {
    if (eventId) {
      const event = await rowClient()
        .from('nonprofit_events')
        .select('id')
        .eq('id', eventId)
        .eq('nonprofit_id', nonprofitId)
        .maybeSingle();
      if (event.error || !event.data)
        return refuse('I could not find that event in your organization.');
    }
    const row: Row = {
      nonprofit_id: nonprofitId,
      event_id: eventId || null,
      title,
      fair_market_value: value ?? 0,
      starting_bid: startingBid ?? 0,
      current_bid: startingBid ?? 0,
      donor_name: textArg(payload, 'donor_name'),
      status: 'Draft',
    };
    const created = await rowClient().from('event_auction_items').insert(row).select('id').single();
    if (created.error || !created.data) {
      return refuse(
        'I could not add that auction item. You may not have permission to edit the catalog.',
      );
    }
    return {
      success: true,
      data: created.data,
      message: `**${title}** is in the auction catalog as a draft.`,
    };
  } catch {
    return refuse('Something went wrong adding that auction item. Nothing was changed.');
  }
};

function lotPatch(p: AssistantActionPayload, live: Row): Row | string {
  if (live.archived !== null && live.archived !== undefined) {
    return 'That lot is archived, so it can no longer be edited.';
  }
  const patch: Row = {};
  if ('title' in p) {
    const title = textArg(p, 'title');
    if (!title) return 'The lot needs a name.';
    patch.title = title;
  }
  if ('status' in p) {
    if (typeof p.status !== 'string' || !EDIT_STATUSES.includes(p.status)) {
      return 'A lot can be a Draft or listed on the bid sheet.';
    }
    if (live.status === 'Sold') return 'That lot is already sold, so its listing stays as it is.';
    patch.status = p.status;
  }
  for (const key of ['starting_bid', 'fair_market_value']) {
    const n = dollars(p, key);
    if (n === null) return 'Amounts must be zero or more.';
    if (n !== undefined) patch[key] = n;
  }
  if ('donor_name' in p) patch.donor_name = textArg(p, 'donor_name');
  return patch;
}

const auctionItemUpdate: AssistantActionHandler = (payload, nonprofitId) =>
  runTenantEdit(
    {
      table: 'event_auction_items',
      idKey: 'item_id',
      columns: {
        title: 'title',
        status: 'status',
        starting_bid: 'starting_bid',
        fair_market_value: 'fair_market_value',
        donor_name: 'donor_name',
        // Read, not edited here: an archived lot is refused. Archiving is its own tool.
        archived: 'deleted_at',
      },
      noun: 'auction item',
      patch: lotPatch,
      done: (live) => `**${String(live.title)}** is updated.`,
    },
    payload,
    nonprofitId,
  );

const auctionItemArchive: AssistantActionHandler = (payload, nonprofitId) =>
  runTenantEdit(
    {
      table: 'event_auction_items',
      idKey: 'item_id',
      columns: { archived: 'deleted_at', title: 'title' },
      noun: 'auction item',
      patch: (p, live) => {
        if (p.archived !== true) return 'Should I archive this lot?';
        if (live.archived !== null && live.archived !== undefined) {
          return 'That lot is already archived.';
        }
        return { deleted_at: new Date().toISOString() };
      },
      done: (live) => `**${String(live.title)}** is archived and out of the catalog.`,
    },
    payload,
    nonprofitId,
  );

export const auctionEditHandlers: Record<string, AssistantActionHandler> = {
  auction_item_add: auctionItemAdd,
  auction_item_update: auctionItemUpdate,
  auction_item_archive: auctionItemArchive,
};
