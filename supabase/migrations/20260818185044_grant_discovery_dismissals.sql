-- grant_discovery_dismissals: typed corrections to the discovery eligibility screen.
--
-- WHY A REASON AND NOT A FLAG. "Not relevant" collapses four unrelated signals, and
-- training on their average teaches the screen nothing useful. Only `not_eligible` says
-- the screen was WRONG; `wrong_focus` is fit, `not_now` is preference, and
-- `already_have` is a dedupe miss. The reason is therefore required, not optional.
--
-- WHY A FIFTH VALUE POINTING THE OTHER WAY. `wrongly_excluded` is raised from a
-- ruled-out row, where the org says the screen excluded them and should not have. That
-- is the FALSE NEGATIVE, and it is otherwise unobservable: a grant wrongly ruled out is
-- one the org never learns existed, so it produces no complaint. Without this value the
-- store would only ever hear that we showed too much, and the honest response to that
-- signal alone is to show less, which is the opposite of the job.
--
-- WHY `scope` IS STORED RATHER THAN DERIVED AT READ TIME. Preference and fit are true
-- for ONE org; an extraction or predicate error is true for everyone who ever sees that
-- notice. If those two ever share a write path, one org's disinterest in arts funding
-- eventually teaches the system that arts grants disqualify every org. Storing the scope
-- makes the routing auditable and makes "which rows may inform a shared predicate" a
-- WHERE clause instead of a convention.
--
-- WHY THE URL IS THE IDENTITY. Discovery is live web retrieval; the opportunity corpus
-- was purged on 2026-08-13, so there is no local row to reference. The verified
-- application URL is what the scan already dedupes on, and `source_url` is what the
-- discovery writeback enqueues, so it is the only stable key available here.
--
-- Additive only. No destructive change. RLS on, org-membership scoped, anon revoked.

create table if not exists public.grant_discovery_dismissals (
  id uuid primary key default gen_random_uuid(),

  -- text, not uuid: public.nonprofits.id is text and every sibling grant table
  -- carries nonprofit_id as text. Verified live before this file was written.
  nonprofit_id text not null,

  -- The verified opportunity page. Identity for the dedupe below.
  opportunity_url text not null,

  -- Provenance carried so a dismissal is readable without re-fetching the page.
  title text,
  funder_name text,

  -- The typed reason. A new value needs a migration, deliberately: silently
  -- accepting an unknown reason is how a label set rots into a free-text column.
  -- `wrongly_excluded` is the OPPOSITE assertion to `not_eligible`, raised from a
  -- ruled-out row. Filing the two under one label would destroy the only signal
  -- this loop needs, so they are separate values on purpose.
  reason text not null check (
    reason in ('not_eligible', 'wrong_focus', 'not_now', 'already_have', 'wrongly_excluded')
  ),

  -- Routing. 'org' suppresses for this org only; 'global' marks a row as eligible
  -- to inform a shared predicate. Only the two eligibility claims may ever be
  -- 'global', and the constraint below enforces that rather than trusting the writer.
  scope text not null default 'org' check (scope in ('org', 'global')),

  -- The page we can re-check the correction against. This is what separates an
  -- extraction error (page says X, we claimed Y) from a predicate error, so it is
  -- the field that makes these labels worth more than a thumbs-down.
  cited_url text,

  -- Optional free text from the user. Never parsed for a verdict.
  note text,

  created_by uuid,

  -- The row contract (docs/engineering/DATA_CONTRACT.md): every public.* row carries
  -- these so RLS, soft-delete, audit logging and warehouse CDC work uniformly.
  -- tenant_id is text generated from nonprofit_id, matching the sibling grant tables
  -- verified live; it is GENERATED, so never insert it.
  tenant_id text not null generated always as (nonprofit_id) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  -- Only an eligibility claim can carry a statement about the world. Preference
  -- and fit are per-org by construction, in both directions.
  constraint grant_discovery_dismissals_scope_requires_eligibility
    check (scope = 'org' or reason in ('not_eligible', 'wrongly_excluded'))
);

-- One dismissal per org per opportunity. A re-dismiss updates the reason rather than
-- accumulating rows, so a count of dismissals is a count of opinions, not of clicks.
create unique index if not exists grant_discovery_dismissals_org_url_key
  on public.grant_discovery_dismissals (nonprofit_id, opportunity_url);

-- The suppression read: "what has this org already dismissed", on every scan.
create index if not exists grant_discovery_dismissals_org_idx
  on public.grant_discovery_dismissals (nonprofit_id, created_at desc);

-- The learning read: corrections that may inform a shared predicate.
create index if not exists grant_discovery_dismissals_global_idx
  on public.grant_discovery_dismissals (reason, created_at desc)
  where scope = 'global';

comment on table public.grant_discovery_dismissals is
  'Typed corrections to the discovery eligibility screen. reason distinguishes an eligibility error from fit or preference; scope keeps per-org suppression separate from anything that may inform a shared predicate.';

alter table public.grant_discovery_dismissals enable row level security;

-- New tables are born granted to anon. RLS would still deny, but an unrevoked grant
-- is a standing SEC-06 finding and the grant is the thing that should not exist.
revoke all on public.grant_discovery_dismissals from anon;
revoke all on public.grant_discovery_dismissals from public;
grant select, insert, update, delete on public.grant_discovery_dismissals to authenticated;

-- Predicate copied verbatim from the live grant_eligibility_decisions policies,
-- including the (select auth.uid()) wrapper that keeps the RLS initplan optimization.
-- Membership is keyed by profile_id; there is no user_id column on nonprofit_team.
create policy "Team can read grant discovery dismissals"
  on public.grant_discovery_dismissals for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

create policy "Team can insert grant discovery dismissals"
  on public.grant_discovery_dismissals for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

create policy "Team can update grant discovery dismissals"
  on public.grant_discovery_dismissals for update to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

create policy "Team can delete grant discovery dismissals"
  on public.grant_discovery_dismissals for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );
