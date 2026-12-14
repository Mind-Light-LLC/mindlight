-- 20260805143122_donor_interactions_and_donor_linked_tasks.sql
--
-- Allocated by: npm run migrations:new -- donor_interactions_and_donor_linked_tasks
--
-- Donor interactions, plus donor linkage on the existing member-task table.
--
-- Why this exists
--   The donor record showed giving history and nothing else. Two vendor table
--   stakes were missing: a note / interaction timeline (the call you made, the
--   coffee you had, the letter you mailed) and a reminder tied to that donor.
--   This adds the one net-new table for the first, and TWO nullable columns to
--   the existing member-task table for the second. Additive only: nothing is
--   dropped, no existing column changes type or nullability, and no existing
--   row is rewritten.
--
-- THE DONOR KEY, and why it is a text column rather than a foreign key
--   There is no donors table in this schema. A donor in this workspace is an
--   in-memory aggregate that src/features/donors/hooks/useDonorList.ts builds by
--   grouping `donations`, keyed by normalized (trimmed, lowercased) email, and
--   when there is no email by `name:<normalized name>`. crm_contacts enriches
--   that aggregate but does not define it: 4,214 contacts carry only 78 real
--   email addresses and zero gift rollups, so a foreign key to crm_contacts(id)
--   would leave most donors unlinkable and would tie a note to an import
--   artifact rather than to a person.
--
--   So anything persisted against a donor carries the SAME derived key the
--   aggregate is built from. `donor_key` is that key, written by the client
--   through one shared normalizer
--   (src/features/donors/donor-activity/donorKey.ts) so the write path and the
--   read path can never disagree about what a donor is. `crm_contact_id` and
--   `donor_email` are nullable PROVENANCE: they record which contact row and
--   which address the key came from, so a future donors table can backfill a
--   real relation without guessing.
--
-- What each column of donor_interactions does
--   - nonprofit_id    Org scope. Drives RLS, and leads the index.
--   - tenant_id       Row-contract tenant scope (DATA_CONTRACT.md). Constrained
--                     equal to nonprofit_id below, so the RLS predicate on
--                     nonprofit_id covers it with no second check to keep in
--                     sync and no way for a caller to file a row under one org
--                     and tenant it to another.
--   - donor_key       The derived donor identity described above. NOT NULL: an
--                     interaction that cannot be attributed has no surface to
--                     appear on.
--   - crm_contact_id  Provenance only. Nullable, no FK, because the aggregate
--                     may have no contact row at all.
--   - donor_email     Provenance only. The address as typed, un-normalized, so
--                     a human can still read who this was about if the key ever
--                     needs re-deriving.
--   - kind            note | call | meeting | email | letter | event. Checked,
--                     because the timeline renders a glyph per kind and an
--                     unknown value would render as a blank row.
--   - occurred_at     When the interaction HAPPENED, which is not when the row
--                     was inserted. The donor tab already learned this with
--                     donations.created_at vs donations.received_date: every
--                     donor read "last gift 5 days ago" because five days ago
--                     was the import. created_at stays the insert time and is
--                     never shown as an interaction date.
--   - subject         Short one-line label. Optional; the timeline falls back
--                     to a kind label when it is blank.
--   - body            The note itself. Optional.
--   - created_by      auth.uid() of the author. Pinned to self by the insert
--                     policy so a teammate cannot forge authorship.
--   - created_at      Row insert time.
--   - updated_at      Maintained by set_donor_interactions_updated_at below.
--   - deleted_at      Soft delete; null means live. Row contract.
--
-- RLS on donor_interactions
--   Default deny, RLS on, authenticated only, no anon path (anon is revoked
--   explicitly rather than left to the absence of a policy, because the legacy
--   donor tables show what happens when a broad grant outlives its policy). All
--   four verbs are covered, select / insert / update / delete, by the normalized
--   `_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin()`
--   pair that public.pledges and public.pledge_installments use. `_internal` is
--   the authoritative platform-admin function; public.is_platform_admin() is a
--   second, divergent copy and is deliberately not used here. The insert policy
--   additionally pins created_by to auth.uid(). No SECURITY DEFINER function is
--   introduced by this migration, and no policy is FOR ALL except the
--   service_role one.
--
--   An interaction body is donor PII (what a supporter said on a call), so the
--   read policy is exactly as tight as the one on the gift rows it sits beside.
--
-- Donor-linked tasks: why nonprofit_member_tasks is EXTENDED, not duplicated
--   public.nonprofit_member_tasks already carries title, body, status, priority,
--   due_date, assigner_profile_id, assignee_profile_id and completed_at, and it
--   already has RLS. A second donor_tasks table would have meant two task
--   systems, two inboxes, and two sets of policies to keep in agreement. The
--   only thing it lacked was donor linkage, so that is the only thing added:
--   two nullable text columns. Every existing row keeps donor_key null and is
--   unaffected; every existing reader keeps working because nothing became
--   required and no existing column changed.
--
--   - donor_key    Same derived key as donor_interactions.donor_key. Null on
--                  ordinary teammate-to-teammate tasks.
--   - donor_label  The donor's display name AS IT READ when the task was made,
--                  denormalized on purpose. The donor list is rebuilt from
--                  donations on every load, and the Today strip must be able to
--                  name the donor without rebuilding the whole aggregate.
--
--   COMPOSITION. This feature's safety argument leans on that table's existing
--   policies, so they were introspected against prod (pg_policy + pg_get_expr)
--   before this was written, not recalled. They cover the new access pattern
--   without change:
--     "Team can read member tasks"   SELECT, authenticated. Any member of the
--        org may read every task in it, which is what the org-wide donor
--        follow-up strip on Today needs.
--     "Team can post member tasks"   INSERT, authenticated. WITH CHECK requires
--        assigner_profile_id = auth.uid(), org membership, and an assignee who
--        is also a member of the same org. A self-assigned donor follow-up
--        (assigner = assignee = the signed-in user) satisfies all three, which
--        is the only shape the donor UI creates.
--     "Assigner or assignee can update member tasks"  UPDATE, authenticated.
--        USING requires membership AND (assigner = uid OR assignee = uid),
--        which is what completing your own follow-up needs.
--   There is NO delete policy on that table, so deletes stay denied to
--   authenticated. The donor follow-up UI therefore offers complete, not delete.
--   Neither new column appears in any policy predicate, so no policy's meaning
--   changes: donor_key is data, never authority.
--
-- Idempotency
--   create table / create index / add column use IF NOT EXISTS. Postgres has no
--   IF NOT EXISTS for CREATE POLICY or CREATE TRIGGER, so each is preceded by
--   DROP ... IF EXISTS to keep this re-runnable.

-- ---------------------------------------------------------------------------
-- 1. donor_interactions
-- ---------------------------------------------------------------------------

create table if not exists public.donor_interactions (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  tenant_id text not null,
  donor_key text not null,
  crm_contact_id uuid,
  donor_email text,
  kind text not null default 'note',
  occurred_at timestamptz not null default now(),
  subject text,
  body text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint donor_interactions_kind_check
    check (kind in ('note', 'call', 'meeting', 'email', 'letter', 'event')),
  constraint donor_interactions_tenant_matches_org
    check (tenant_id = nonprofit_id)
);

-- The one query this table exists to serve: every live interaction for one
-- donor in one org, newest first. Leading (nonprofit_id, donor_key) also serves
-- an org-wide recent-activity read without a second index.
create index if not exists idx_donor_interactions_org_donor_occurred
  on public.donor_interactions (nonprofit_id, donor_key, occurred_at desc);

alter table public.donor_interactions enable row level security;

-- anon holds full grants on the legacy donor tables; do not add another one.
revoke all on public.donor_interactions from anon;

drop policy if exists "donor_interactions_select_norm" on public.donor_interactions;
create policy "donor_interactions_select_norm" on public.donor_interactions for select to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_interactions_insert_norm" on public.donor_interactions;
create policy "donor_interactions_insert_norm" on public.donor_interactions for insert to authenticated
  with check (
    (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
    and (created_by is null or created_by = auth.uid())
  );

drop policy if exists "donor_interactions_update_norm" on public.donor_interactions;
create policy "donor_interactions_update_norm" on public.donor_interactions for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_interactions_delete_norm" on public.donor_interactions;
create policy "donor_interactions_delete_norm" on public.donor_interactions for delete to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_interactions_service_all" on public.donor_interactions;
create policy "donor_interactions_service_all" on public.donor_interactions for all to service_role
  using (true) with check (true);

drop trigger if exists set_donor_interactions_updated_at on public.donor_interactions;
create trigger set_donor_interactions_updated_at
  before update on public.donor_interactions
  for each row execute function public.update_updated_at_column();

comment on table public.donor_interactions is
  'Notes, calls, meetings, letters and other logged touches for one donor. Keyed by donor_key, the same normalized email-or-name key the in-memory donor aggregate is built from, because this schema has no donors table.';
comment on column public.donor_interactions.donor_key is
  'Normalized donor identity: lowercased trimmed email, else name:<lowercased trimmed name>. Written through src/features/donors/donor-activity/donorKey.ts so read and write agree.';
comment on column public.donor_interactions.occurred_at is
  'When the interaction happened. NOT the row insert time; created_at is that.';

-- ---------------------------------------------------------------------------
-- 2. Donor linkage on the existing member-task table (additive, nullable)
-- ---------------------------------------------------------------------------

alter table public.nonprofit_member_tasks
  add column if not exists donor_key text;

alter table public.nonprofit_member_tasks
  add column if not exists donor_label text;

-- Partial index: only donor-linked tasks are read by this path, and the
-- overwhelming majority of rows are ordinary teammate tasks with a null key.
create index if not exists idx_member_tasks_donor_key
  on public.nonprofit_member_tasks (nonprofit_id, donor_key)
  where donor_key is not null;

comment on column public.nonprofit_member_tasks.donor_key is
  'When set, this task is a follow-up about the donor with this derived key (see donor_interactions.donor_key). Null for ordinary teammate-to-teammate tasks. Data only: no RLS policy reads it.';
comment on column public.nonprofit_member_tasks.donor_label is
  'Donor display name as it read when the follow-up was created. Denormalized so the Today strip can name the donor without rebuilding the donor aggregate.';
