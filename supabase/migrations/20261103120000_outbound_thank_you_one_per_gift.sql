-- 20261103120000_outbound_thank_you_one_per_gift.sql
--
-- Allocated by: npm run migrations:new -- outbound_thank_you_one_per_gift
--
-- ============================================================================
-- One donor thank-you per gift, enforced at the database
-- ============================================================================
-- WHY
--   outbound-approval is the only door through which a donor thank-you is
--   drafted, approved, and sent. Its stageThankYou guarded only
--   donations.thanked_at, a stamp written at SEND time, so a second thank-you
--   draft could be staged for the same gift while the first sat awaiting
--   approval. Both drafts could then be approved and sent, putting two
--   identical thank-you emails in a donor's inbox for one gift. The "owed a
--   note" list (listPendingThanks) had the same blind spot: it filtered only
--   on thanked_at IS NULL, so a gift stayed actionable while a draft for it
--   was already staged. The sibling volunteer-confirmation path dedupes its
--   list from outbound_messages; the thanks path missed that treatment.
--
--   The Edge path now checks outbound_messages before staging and lists
--   (see stageActions.ts and pendingWork.ts). This migration is the backstop
--   the code alone cannot be: a partial UNIQUE INDEX that refuses a second
--   live donor_thank_you row for the same donation even through the generic
--   `stage` action or two concurrent stage requests that both pass the
--   pre-insert check.
--
--   "Live" is the index predicate: donation_id is not null (a thank-you
--   addressed without a gift link is out of scope), kind = 'donor_thank_you',
--   deleted_at is null (soft-deleted history does not block), and
--   status <> 'cancelled' (a rejected draft releases the slot, so the gift
--   can be re-drafted). Sent and failed rows DO hold the slot: a sent
--   thank-you is the record that the gift was thanked, and a failed one is
--   still in the queue for retry, so neither should allow a second draft to
--   accumulate. Cancel a failed draft first to re-stage.
--
-- SAFETY
--   Additive: one index, plus a one-time UPDATE that retires duplicates that
--   already exist (the bug has been live since 2026-08-13, so the index
--   cannot be created until they are cleared). No table, column, policy,
--   trigger, or grant changes. Rows are retired with status = 'cancelled',
--   not hard-deleted, so the audit history of every duplicate is preserved;
--   the touch trigger outbound_messages_touch_updated_at stamps updated_at
--   on the UPDATE. The coordination status trigger
--   coordination_on_outbound_message_status fires only when enquiry_id is
--   not null, and donor_thank_you rows never carry an enquiry_id, so this
--   UPDATE has no coordination side effects.
--
--   The retire keeps the most-progressed row per donation_id (sent before
--   approved, approved before staged, staged before drafted, drafted before
--   failed) and on a tie the latest by created_at. That preserves the
--   delivered email when a send and a leftover draft both exist.
--
--   Existing duplicate pairs are expected to be few or none: the trigger
--   requires two stage actions on the same gift between the first stage and
--   the first send, and the ordinary single-user flow drafts once and
--   approves. The cleanup is defensive so the index builds regardless.
--
-- REVERSAL
--   drop index public.outbound_messages_one_thank_you_per_gift; cancelled
--   duplicates are NOT automatically restored (they were never meant to
--   exist), but they remain in the table for manual review.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Retire duplicate live donor_thank_you rows so the index can build.
--    One row kept per donation_id; the rest set to 'cancelled'. History is
--    preserved (no hard delete), and updated_at is stamped by the touch
--    trigger.
-- ----------------------------------------------------------------------------
with ranked as (
  select
    id,
    row_number() over (
      partition by donation_id
      order by
        case status
          when 'sent'     then 0
          when 'approved' then 1
          when 'staged'   then 2
          when 'drafted'  then 3
          when 'failed'   then 4
          else                 5
        end,
        created_at desc
    ) as rn
  from public.outbound_messages
  where donation_id is not null
    and kind = 'donor_thank_you'
    and deleted_at is null
    and status <> 'cancelled'
)
update public.outbound_messages as m
  set status = 'cancelled'
from ranked
where m.id = ranked.id
  and ranked.rn > 1;

-- ----------------------------------------------------------------------------
-- 2. The unique backstop. Partial to match "live": a cancelled or
--    soft-deleted draft releases the slot, and a thank-you without a gift
--    link is out of scope.
-- ----------------------------------------------------------------------------
create unique index if not exists outbound_messages_one_thank_you_per_gift
  on public.outbound_messages (donation_id)
  where donation_id is not null
    and kind = 'donor_thank_you'
    and deleted_at is null
    and status <> 'cancelled';

comment on index public.outbound_messages_one_thank_you_per_gift is
  'One live donor thank-you per gift. The Edge stage/list paths check first; this index is the race and generic-stage backstop that refuses a second non-cancelled, non-deleted donor_thank_you row for the same donation. Cancelled and soft-deleted drafts release the slot so a gift can be re-drafted. See 20261103120000_outbound_thank_you_one_per_gift.sql.';
