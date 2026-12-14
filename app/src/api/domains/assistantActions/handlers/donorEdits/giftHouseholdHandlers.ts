import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import {
  addDonorHouseholdMember,
  createDonationSoftCredit,
  createDonorHousehold,
} from '../../../donorHouseholds';
import {
  archiveValue,
  bool,
  currentUserId,
  created,
  db,
  differs,
  done,
  liveValues,
  nothingToChange,
  notFound,
  num,
  oneChanged,
  refuse,
  settle,
  staleRefusal,
  str,
  textPatch,
} from './editKit';

/**
 * Client handlers for the Donors edit tools, part one: gifts, households,
 * household members, soft credits (PHIL-EDIT-DONORS). They run only after the
 * person approves Phil's card (`assistantActions.executeWorkItem`).
 *
 * Every read and write is constrained to `nonprofitId`, the org the approval
 * path resolved from the work item, never an org named in the payload. Edit
 * handlers re-read the record and refuse a stale "from" before writing. Archive
 * writes `deleted_at`; nothing here deletes a row.
 *
 * The arg-key to column maps below mirror the `change.current` maps in
 * `supabase/functions/_shared/lam/tools/donors/giftHouseholdTools.ts`; the two
 * runtimes cannot import each other, so they are kept in step by the tests.
 *
 * Each update names its columns in an object literal so the schema gate can
 * read them; a column left undefined is dropped when the body is serialized,
 * so only the approved values are written.
 *
 * No `any`, no em dashes.
 */

export const MEMBER_ROLES = ['primary', 'spouse', 'member'];
export const CREDIT_REASONS = ['matching_gift', 'solicited', 'household', 'other'];

const GIFT_COLUMNS = { fund: 'fund', thanked: 'thanked_at' };

const updateDonorGift: AssistantActionHandler = async (payload, nonprofitId) => {
  const id = str(payload, 'donation_id');
  if (!id) return refuse('Phil needs the gift id to change a gift.');
  const read = await settle(
    db()
      .from('donations')
      .select('id, fund, thanked_at')
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  const live = liveValues(read, GIFT_COLUMNS);
  if (!live) return refuse(notFound('gift'));
  const stale = staleRefusal(payload, live);
  if (stale) return refuse(stale);

  const patch: Record<string, unknown> = {};
  const fund = textPatch(payload, 'fund');
  if (fund !== undefined && fund !== live.fund) patch.fund = fund;
  const thanked = bool(payload, 'thanked');
  if (thanked === false) {
    return refuse(
      'Phil can mark a gift as thanked, but not undo it. Change that on the gift itself.',
    );
  }
  if (thanked === true && live.thanked === null) {
    patch.thanked_at = new Date().toISOString();
    const userId = await currentUserId();
    if (userId) patch.thanked_by = userId;
  }
  if (Object.keys(patch).length === 0) return refuse(nothingToChange('gift'));

  const result = oneChanged(
    await settle(
      db()
        .from('donations')
        .update({ fund: patch.fund, thanked_at: patch.thanked_at, thanked_by: patch.thanked_by })
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId)
        .select('id')
        .maybeSingle(),
    ),
  );
  if (!result.ok) return refuse(`Could not update the gift: ${result.message}`);
  return done('The gift was updated.', { id });
};

const createHousehold: AssistantActionHandler = async (payload, nonprofitId) => {
  const name = str(payload, 'name');
  if (!name) return refuse('A household needs a name.');
  const res = await createDonorHousehold({
    nonprofit_id: nonprofitId,
    name,
    primary_donor_key: str(payload, 'primary_donor_key'),
  });
  return created(res, 'create the household', `Household **${name}** created.`);
};

const HOUSEHOLD_COLUMNS = {
  name: 'name',
  primary_donor_key: 'primary_donor_key',
  archived: 'deleted_at',
};

const updateHousehold: AssistantActionHandler = async (payload, nonprofitId) => {
  const id = str(payload, 'household_id');
  if (!id) return refuse('Phil needs the household id to change a household.');
  const read = await settle(
    db()
      .from('donor_households')
      .select('id, name, primary_donor_key, deleted_at')
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  const live = liveValues(read, HOUSEHOLD_COLUMNS);
  if (!live) return refuse(notFound('household'));
  const stale = staleRefusal(payload, live);
  if (stale) return refuse(stale);

  const patch: Record<string, unknown> = {};
  if ('name' in payload) {
    const name = str(payload, 'name');
    if (!name) return refuse('A household needs a name.');
    patch.name = name;
  }
  const primary = textPatch(payload, 'primary_donor_key');
  if (primary !== undefined) patch.primary_donor_key = primary;
  const deletedAt = archiveValue(payload, live.archived);
  if (deletedAt !== undefined) patch.deleted_at = deletedAt;
  if (!differs(patch, live, HOUSEHOLD_COLUMNS)) return refuse(nothingToChange('household'));

  const result = oneChanged(
    await settle(
      db()
        .from('donor_households')
        .update({
          name: patch.name,
          primary_donor_key: patch.primary_donor_key,
          deleted_at: patch.deleted_at,
        })
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId)
        .select('id')
        .maybeSingle(),
    ),
  );
  if (!result.ok) return refuse(`Could not update the household: ${result.message}`);
  return done('The household was updated.', { id });
};

const addMember: AssistantActionHandler = async (payload, nonprofitId) => {
  const householdId = str(payload, 'household_id');
  const donorKey = str(payload, 'donor_key');
  if (!householdId || !donorKey) {
    return refuse('Phil needs the household and the donor to add a member.');
  }
  const role = str(payload, 'member_role') ?? 'member';
  if (!MEMBER_ROLES.includes(role)) return refuse('The role must be primary, spouse, or member.');
  const owner = await settle(
    db()
      .from('donor_households')
      .select('id')
      .eq('id', householdId)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  if (!liveValues(owner, {})) return refuse(notFound('household'));
  const res = await addDonorHouseholdMember({
    nonprofit_id: nonprofitId,
    household_id: householdId,
    donor_key: donorKey,
    member_role: role,
  });
  return created(res, 'add the member', 'The donor was added to the household.');
};

const MEMBER_COLUMNS = { member_role: 'member_role', archived: 'deleted_at' };

const updateMember: AssistantActionHandler = async (payload, nonprofitId) => {
  const id = str(payload, 'member_id');
  if (!id) return refuse('Phil needs the membership id to change a household member.');
  const read = await settle(
    db()
      .from('donor_household_members')
      .select('id, member_role, deleted_at')
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  const live = liveValues(read, MEMBER_COLUMNS);
  if (!live) return refuse(notFound('household member'));
  const stale = staleRefusal(payload, live);
  if (stale) return refuse(stale);

  const patch: Record<string, unknown> = {};
  const role = str(payload, 'member_role');
  if (role !== null) {
    if (!MEMBER_ROLES.includes(role)) return refuse('The role must be primary, spouse, or member.');
    patch.member_role = role;
  }
  const deletedAt = archiveValue(payload, live.archived);
  if (deletedAt !== undefined) patch.deleted_at = deletedAt;
  if (!differs(patch, live, MEMBER_COLUMNS)) return refuse(nothingToChange('household member'));

  const result = oneChanged(
    await settle(
      db()
        .from('donor_household_members')
        .update({ member_role: patch.member_role, deleted_at: patch.deleted_at })
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId)
        .select('id')
        .maybeSingle(),
    ),
  );
  if (!result.ok) return refuse(`Could not update the household member: ${result.message}`);
  return done('The household member was updated.', { id });
};

const addSoftCredit: AssistantActionHandler = async (payload, nonprofitId) => {
  const donationId = str(payload, 'donation_id');
  const donorKey = str(payload, 'donor_key');
  if (!donationId || !donorKey) {
    return refuse('Phil needs the gift and the person to add a soft credit.');
  }
  const reason = str(payload, 'credit_reason') ?? 'other';
  if (!CREDIT_REASONS.includes(reason)) {
    return refuse('That is not a soft credit reason the workspace knows.');
  }
  const amount = num(payload, 'amount');
  if (amount !== null && amount < 0) return refuse('A soft credit amount cannot be negative.');
  const gift = await settle(
    db()
      .from('donations')
      .select('id')
      .eq('id', donationId)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  if (!liveValues(gift, {})) return refuse(notFound('gift'));
  const res = await createDonationSoftCredit({
    nonprofit_id: nonprofitId,
    donation_id: donationId,
    donor_key: donorKey,
    amount,
    credit_reason: reason,
  });
  return created(
    res,
    'add the soft credit',
    'Soft credit added. The gift and its totals are unchanged.',
  );
};

const SOFT_CREDIT_COLUMNS = {
  amount: 'amount',
  credit_reason: 'credit_reason',
  archived: 'deleted_at',
};

const updateSoftCredit: AssistantActionHandler = async (payload, nonprofitId) => {
  const id = str(payload, 'soft_credit_id');
  if (!id) return refuse('Phil needs the soft credit id to change it.');
  const read = await settle(
    db()
      .from('donation_soft_credits')
      .select('id, amount, credit_reason, deleted_at')
      .eq('id', id)
      .eq('nonprofit_id', nonprofitId)
      .limit(1),
  );
  const live = liveValues(read, SOFT_CREDIT_COLUMNS);
  if (!live) return refuse(notFound('soft credit'));
  const stale = staleRefusal(payload, live);
  if (stale) return refuse(stale);

  const patch: Record<string, unknown> = {};
  if ('amount' in payload) {
    const amount = num(payload, 'amount');
    if (amount !== null && amount < 0) return refuse('A soft credit amount cannot be negative.');
    patch.amount = amount;
  }
  const reason = str(payload, 'credit_reason');
  if (reason !== null) {
    if (!CREDIT_REASONS.includes(reason)) {
      return refuse('That is not a soft credit reason the workspace knows.');
    }
    patch.credit_reason = reason;
  }
  const deletedAt = archiveValue(payload, live.archived);
  if (deletedAt !== undefined) patch.deleted_at = deletedAt;
  if (!differs(patch, live, SOFT_CREDIT_COLUMNS)) return refuse(nothingToChange('soft credit'));

  const result = oneChanged(
    await settle(
      db()
        .from('donation_soft_credits')
        .update({
          amount: patch.amount,
          credit_reason: patch.credit_reason,
          deleted_at: patch.deleted_at,
        })
        .eq('id', id)
        .eq('nonprofit_id', nonprofitId)
        .select('id')
        .maybeSingle(),
    ),
  );
  if (!result.ok) return refuse(`Could not update the soft credit: ${result.message}`);
  return done('The soft credit was updated. The gift and its totals are unchanged.', { id });
};

/** Column maps, exported so tests can pin them to the Edge declarations. */
export const GIFT_HOUSEHOLD_COLUMN_MAPS = {
  update_donor_gift: GIFT_COLUMNS,
  update_donor_household: HOUSEHOLD_COLUMNS,
  update_household_member: MEMBER_COLUMNS,
  update_soft_credit: SOFT_CREDIT_COLUMNS,
} as const;

export const giftHouseholdHandlers: Record<string, AssistantActionHandler> = {
  update_donor_gift: updateDonorGift,
  create_donor_household: createHousehold,
  update_donor_household: updateHousehold,
  add_household_member: addMember,
  update_household_member: updateMember,
  add_soft_credit: addSoftCredit,
  update_soft_credit: updateSoftCredit,
};
