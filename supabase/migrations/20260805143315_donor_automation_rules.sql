-- 20260805143315_donor_automation_rules.sql
--
-- Allocated by: npm run migrations:new -- donor_automation_rules
--
-- Donor automation rules: org-scoped, human-authored "when X, do Y" rules for
-- the donors workspace (Outreach > Automations).
--
-- WHY THIS EXISTS
--   Stewardship work is repetitive and easy to drop. A first gift arrives and
--   nobody welcomes the donor. A large gift lands on a Friday and the thank-you
--   never gets written. A faithful donor goes quiet and nobody notices until the
--   year-end report. Every competing donor CRM answers this with trigger-based
--   automation, and this repo had nowhere to persist such a rule at all. This
--   migration adds the one net-new table: one row per named rule, with the
--   trigger and the action each stored as a closed-vocabulary kind plus an
--   opaque jsonb config.
--
-- WHAT THIS TABLE IS NOT, and this is the part a future reader must not get
-- wrong.
--   There is no scheduler behind it. Nothing in the database runs these rules:
--   no pg_cron job, no trigger, no edge function. Rules are evaluated in the
--   BROWSER, by the donors workspace, when a human opens the Automations tab,
--   and `last_evaluated_at` records exactly that and nothing more. The UI says
--   so in plain words. A row here is a stored intention plus a record of what
--   has already been acted on. It is not a daemon, and no reader of this table
--   should describe it as one.
--
--   A rule also never sends anything. The two actions it can take are (a) create
--   a follow-up task through the governed `member-task-assign` work item, and
--   (b) queue a `stewardship-send` work item, which is high-risk at every
--   autonomy level and therefore always waits for a human approver in
--   Outreach > Sent & Pending. Both run under the signed-in user's own session
--   and pass the same capability gate as any other write in the product.
--
-- WHAT EACH COLUMN DOES
--   - nonprofit_id      Org scope. Drives RLS via _internal.is_member_of_tenant.
--   - tenant_id         The row contract's tenant scope (DATA_CONTRACT.md). It
--                       is NOT NULL with no default, so the client writes it
--                       equal to nonprofit_id, exactly as public.pledges and
--                       public.pledge_installments already do.
--   - name              Human label the org gave the rule.
--   - trigger_kind      Closed vocabulary, pinned by the CHECK below:
--                         first_gift        the donor's first recorded gift is recent
--                         gift_at_or_above  a recent gift at or above an amount
--                         gone_quiet        no gift for longer than the org's own
--                                           observed giving cadence
--                         gift_anniversary  the anniversary of the first gift is near
--   - trigger_config    Thresholds for the kind above (withinDays, minAmount,
--                       cadenceMultiple, windowDays). The shape is owned and
--                       validated by the client rule builder, not by this table,
--                       so a new threshold never needs a new column.
--   - action_kind       Closed vocabulary, pinned by the CHECK below:
--                         create_task       post a follow-up task to the author
--                         draft_thank_you   queue a thank-you draft for approval
--   - action_config     Action parameters (task title, note subject).
--   - is_active         Off means the rule is stored but never evaluated.
--   - last_evaluated_at When a browser last CHECKED this rule. Null means never.
--                       It is not a claim that anything ran, matched, or sent.
--   - fired_keys        The idempotency ledger, and the reason it is its own
--                       column rather than a corner of trigger_config: that jsonb
--                       is the human's configuration and an evaluation pass must
--                       never rewrite it. Each entry is an opaque
--                       "<donor key>::<discriminator>" string the client composes,
--                       so re-opening the workspace cannot post the same task or
--                       queue the same draft twice for the same donor and the same
--                       occurrence. The client trims it to a bounded length.
--   - created_by        auth.uid() of the author, for provenance. Not a policy
--                       input: any active member may edit any rule, matching how
--                       donor_segments already behaves.
--   - created_at        Set on insert.
--   - updated_at        Maintained by the set_updated_at trigger below.
--   - deleted_at        Soft delete, per the row contract. Deleting a rule in the
--                       UI stamps this rather than removing the row, and every
--                       read filters `deleted_at is null`, so an org never loses
--                       the record of what it once automated.
--
--   source_system / source_record_id are deliberately absent. They are the
--   contract's recommended (non-blocking) pair for rows that can arrive from a
--   connector import, and an automation rule can only ever be authored in this
--   product. Adding them would be two columns that are always the same constant.
--
-- RLS
--   Default deny, RLS on, authenticated only, and anon is explicitly revoked
--   (anon holds broad legacy grants on the older donor tables; this table starts
--   clean and stays that way). All four verbs are scoped by
--   _internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin(),
--   the authoritative pair. NOT public.is_platform_admin(): two divergent
--   functions exist and _internal is the one the rest of the donor surface uses.
--   Each verb gets its own policy rather than one FOR ALL policy, so a later
--   tightening has somewhere to land and SEC-01 has nothing to report.
--
--   This table holds no donor PII. A rule stores thresholds plus opaque donor
--   keys the client derives; never a name, an email, or an amount given. It is
--   scoped like the PII tables regardless, so a rule set never leaks across orgs.
--
-- TRIGGERS
--   set_donor_automation_rules_updated_at uses public.update_updated_at_column(),
--   the baseline helper donor_segments and the program tables use.
--
--   Deliberately NO audit trigger. donor_segments carries fn_audit_log() because
--   a segment row changes only when a human edits it. A rule row is written on
--   every evaluation pass (last_evaluated_at, fired_keys), so an audit trigger
--   here would append a row to the audit log every time anyone opens the donors
--   workspace. That is noise, not a trail, and it would bury the human-authored
--   edits the trail exists to record. The acts that matter, the task and the
--   draft, are already audited by the assistant-action audit path.
--
-- IDEMPOTENCY
--   create table / index use IF NOT EXISTS. Postgres has no IF NOT EXISTS for
--   CREATE POLICY or CREATE TRIGGER, so those are preceded by DROP ... IF EXISTS
--   to keep the migration re-runnable.

create table if not exists public.donor_automation_rules (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  tenant_id text not null,
  name text not null,
  trigger_kind text not null,
  trigger_config jsonb not null default '{}'::jsonb,
  action_kind text not null,
  action_config jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  last_evaluated_at timestamptz,
  fired_keys jsonb not null default '[]'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- The closed vocabularies, pinned in the database rather than only in the
-- bundle. The client catalog in
-- src/features/donors/donor-automations/automationCatalog.ts (TRIGGER_KINDS and
-- ACTION_KINDS) must stay in lockstep with these two lists. A drift raises 23514
-- on insert, which is the intended loud failure rather than a silently stored
-- rule that nothing can evaluate.
alter table public.donor_automation_rules
  drop constraint if exists donor_automation_rules_trigger_kind_check;
alter table public.donor_automation_rules
  add constraint donor_automation_rules_trigger_kind_check
  check (trigger_kind in ('first_gift', 'gift_at_or_above', 'gone_quiet', 'gift_anniversary'));

alter table public.donor_automation_rules
  drop constraint if exists donor_automation_rules_action_kind_check;
alter table public.donor_automation_rules
  add constraint donor_automation_rules_action_kind_check
  check (action_kind in ('create_task', 'draft_thank_you'));

create index if not exists idx_donor_automation_rules_nonprofit
  on public.donor_automation_rules (nonprofit_id, is_active);

alter table public.donor_automation_rules enable row level security;

-- anon holds full grants on the legacy donor tables; do not add another one.
revoke all on public.donor_automation_rules from anon;

drop policy if exists "donor_automation_rules_select_norm" on public.donor_automation_rules;
create policy "donor_automation_rules_select_norm" on public.donor_automation_rules for select to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_automation_rules_insert_norm" on public.donor_automation_rules;
create policy "donor_automation_rules_insert_norm" on public.donor_automation_rules for insert to authenticated
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_automation_rules_update_norm" on public.donor_automation_rules;
create policy "donor_automation_rules_update_norm" on public.donor_automation_rules for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_automation_rules_delete_norm" on public.donor_automation_rules;
create policy "donor_automation_rules_delete_norm" on public.donor_automation_rules for delete to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_automation_rules_service_all" on public.donor_automation_rules;
create policy "donor_automation_rules_service_all" on public.donor_automation_rules for all to service_role using (true) with check (true);

drop trigger if exists set_donor_automation_rules_updated_at on public.donor_automation_rules;
create trigger set_donor_automation_rules_updated_at
  before update on public.donor_automation_rules
  for each row execute function public.update_updated_at_column();

-- end of migration: donor_automation_rules
