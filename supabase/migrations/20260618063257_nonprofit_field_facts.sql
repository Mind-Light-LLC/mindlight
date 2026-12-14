-- Build-plan 4.2: nonprofit_field_facts, the verified-data resolver projection.
-- Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 2 (semantic layer: "nonprofit_field_facts the
-- verified-data resolver projection"), section 5 step 3 (bi-temporal conflict resolution / survivorship),
-- section 9 step 2, section 10 decision 4 (UNIFIED scope) and the Phase-4 build sequence (4.2).
--
-- ONE ROW = the resolved / winning value for one (nonprofit, field) at a point in bi-temporal time, plus
-- the competing-assertion provenance needed to re-resolve. This is the per-field semantic projection over
-- the Memory Assertion model (section 3): a field fact is a per-field assertion. It is the write-time
-- precedence layer of the memory moat (the W3C VC grounding layer).
--
-- INVALIDATE-DON'T-DELETE / BI-TEMPORAL: superseding a winner closes its valid_to and writes a new row
-- pointing back via superseded_by; the prior winner is never deleted. The live winner per (nonprofit_id,
-- field_key) is the single row with valid_to IS NULL, enforced by a PARTIAL UNIQUE INDEX.
--
-- PRECEDENCE (SCORE-INTEGRITY NON-NEGOTIABLE): the resolver ranks competing assertions ONLY by
--   1. provided > inferred (the org stated it beats an AI inferring it),
--   2. then higher verification level (L4 official/independent > ... > L0 self-attested/heuristic),
--   3. then most-recent (bi-temporal observed_at, then valid_from),
--   4. then a deterministic content-hash tiebreak.
-- NEVER by tier, payment, or partnership. A hard conflict (two equally-ranked PROVIDED sources that
-- disagree on value) is NOT silently resolved; the resolver flags it for the phil_suggested_edits arbiter.
-- The precedence engine itself lives in TS (src/api/domains/intelligence/fieldFactResolver.ts), modeled on
-- the existing provenance ladder (src/types/provenance.ts) and survivorship.ts; this table is its store.
--
-- ADDITIVE / NET-NEW table. Idempotent (create table if not exists, do-guarded constraints, create index
-- if not exists, drop-then-create policies). RLS ON, DEFAULT-DENY: members of the nonprofit may READ; there
-- is NO anon read (this is org data, not public) and NO app-role write policy (writes are service-role /
-- Edge only, the same posture as mission_ledger_revisions). The tenant key is nonprofit_id (text), matching
-- the rest of the org-owned schema; tenant_id is the generated row-contract shadow.

begin;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Table
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.nonprofit_field_facts (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  -- Row-contract tenant key. Shadows nonprofit_id (text) at zero write cost; becomes the authoritative
  -- key after the planned uuid tenant migration. Same pattern as the Mission Ledger tables.
  tenant_id text not null generated always as (nonprofit_id) stored,

  -- The dotted field path this fact resolves, e.g. mission.primary_population. The unit of resolution.
  field_key text not null,

  -- The winning value. `value` is the natural-language / scalar source of truth; `value_structured` is the
  -- typed projection (the same content-is-truth, structured-is-derived split as the assertion model).
  value text,
  value_structured jsonb not null default '{}'::jsonb,

  -- The winning assertion's provenance, plus enough of the competing set to re-resolve. Shape mirrors the
  -- Memory Assertion provenance (section 3): { source, method, provided_or_inferred, actor, evidence,
  -- competitors: [{ provided_or_inferred, verification_level, observed_at, content_hash, source }] }.
  provenance jsonb not null default '{}'::jsonb,

  -- The existing L0..L4 verification ladder (src/types/provenance.ts). Text, CHECKed to the ladder. This is
  -- precedence rank 2. It is derived from the source + evidence, NEVER from tier/payment/partner.
  verification_level text not null default 'L0',

  -- The GDPR Art.20 + trust pivot and precedence rank 1: did the org PROVIDE this value or did an AI INFER
  -- it. NOT NULL here (unlike phil_memory_entries, where legacy rows are unlabelled): a resolved field fact
  -- is always written by the resolver, which always knows the winning assertion's label.
  provided_or_inferred text not null,

  -- Resolver confidence for the winning value (0..1). A secondary, dampening signal; it does NOT outrank
  -- the ladder. Defaults to 0 so an unscored write is honestly low, never falsely confident.
  confidence numeric not null default 0,

  -- Bi-temporal validity (section 3 `temporal`):
  --   valid_from / valid_to = when the fact is/was true in the real world (open valid_to = current winner).
  --   observed_at           = when the winning source stated / observed it.
  --   recorded_at           = when Mind Light ingested it (provenance time).
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  observed_at timestamptz not null default now(),
  recorded_at timestamptz not null default now(),

  -- sha256 hex digest of the winning `value` (encode(digest(value,'sha256'),'hex')). Durable integrity +
  -- cross-system dedup key + the deterministic precedence tiebreak. Mirrors phil_memory_entries.content_hash.
  content_hash text,

  -- When this row was retired, the id of the NEWER winning row that replaced it. NULL on the live winner.
  -- The forward pointer that makes the supersession chain walkable without deleting history.
  superseded_by uuid references public.nonprofit_field_facts(id) on delete set null,

  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Present for row-contract compliance. The real lifecycle is bi-temporal supersession (valid_to +
  -- superseded_by), not soft-delete; deleted_at stays NULL in normal operation. See the row-contract
  -- allowlist entry for nonprofit_field_facts.
  deleted_at timestamptz
);

comment on table public.nonprofit_field_facts is
  'Verified-data resolver projection (build-plan 4.2). One row = the resolved winning value for one '
  '(nonprofit, field_key) at a point in bi-temporal time, plus the competing-assertion provenance to '
  're-resolve. Per-field projection over the Memory Assertion model (MEMORY_ARCHITECTURE.md section 3). '
  'Append-only + invalidate-don''t-delete: superseding closes valid_to and links superseded_by; the live '
  'winner is the row with valid_to IS NULL (partial unique index). Precedence ranks ONLY by '
  'provided>inferred, then verification ladder, then recency, then content_hash; NEVER by tier/payment/'
  'partner. Hard conflicts route to the phil_suggested_edits arbiter. RLS: members read, no anon, '
  'service-role / Edge writes only.';

comment on column public.nonprofit_field_facts.field_key is
  'Dotted field path resolved, e.g. mission.primary_population. The unit of resolution.';
comment on column public.nonprofit_field_facts.value is
  'The winning value (natural-language / scalar source of truth). value_structured is the typed projection.';
comment on column public.nonprofit_field_facts.provenance is
  'Winning assertion provenance + the competing set needed to re-resolve. Mirrors the Memory Assertion '
  'provenance shape (section 3): { source, method, provided_or_inferred, actor, evidence[], competitors[] }.';
comment on column public.nonprofit_field_facts.verification_level is
  'L0..L4 verification ladder (src/types/provenance.ts). Precedence rank 2. Derived from source + evidence, '
  'NEVER from tier/payment/partner.';
comment on column public.nonprofit_field_facts.provided_or_inferred is
  'GDPR Art.20 + trust pivot and precedence rank 1: did the org PROVIDE this value (''provided'') or did an '
  'AI INFER it (''inferred''). NOT NULL: the resolver always knows the winning assertion''s label.';
comment on column public.nonprofit_field_facts.valid_to is
  'Bi-temporal: when this winner stopped being current. NULL = the live winner. Superseding closes this; the '
  'row is never deleted (invalidate-don''t-delete).';
comment on column public.nonprofit_field_facts.content_hash is
  'sha256 hex of `value`. Durable integrity + dedup key + the deterministic precedence tiebreak.';
comment on column public.nonprofit_field_facts.superseded_by is
  'On a retired row, the id of the newer winning row that replaced it. NULL on the live winner.';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Constraints (do-guarded so the migration is idempotent)
-- ────────────────────────────────────────────────────────────────────────────

-- provided_or_inferred is one of the two honest labels.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'nonprofit_field_facts_provided_or_inferred_check'
      and conrelid = 'public.nonprofit_field_facts'::regclass
  ) then
    alter table public.nonprofit_field_facts
      add constraint nonprofit_field_facts_provided_or_inferred_check
      check (provided_or_inferred in ('provided', 'inferred'));
  end if;
end$$;

-- verification_level is on the L0..L4 ladder (matches src/types/provenance.ts VerificationLevel).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'nonprofit_field_facts_verification_level_check'
      and conrelid = 'public.nonprofit_field_facts'::regclass
  ) then
    alter table public.nonprofit_field_facts
      add constraint nonprofit_field_facts_verification_level_check
      check (verification_level in ('L0', 'L1', 'L2', 'L3', 'L4'));
  end if;
end$$;

-- confidence is a probability in [0,1].
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'nonprofit_field_facts_confidence_range_check'
      and conrelid = 'public.nonprofit_field_facts'::regclass
  ) then
    alter table public.nonprofit_field_facts
      add constraint nonprofit_field_facts_confidence_range_check
      check (confidence >= 0 and confidence <= 1);
  end if;
end$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Indexes
-- ────────────────────────────────────────────────────────────────────────────

-- The live winner is unique per (nonprofit_id, field_key): at most one open (valid_to IS NULL) row. This
-- is the projection invariant the resolver upholds (it closes the prior winner before/at the new insert).
create unique index if not exists uq_nonprofit_field_facts_live_winner
  on public.nonprofit_field_facts (nonprofit_id, field_key)
  where valid_to is null;

-- Read the live winner set for a workspace (the common projection read).
create index if not exists idx_nonprofit_field_facts_live
  on public.nonprofit_field_facts (nonprofit_id, field_key)
  where valid_to is null;

-- Walk the bi-temporal history for one field (most-recent first).
create index if not exists idx_nonprofit_field_facts_history
  on public.nonprofit_field_facts (nonprofit_id, field_key, recorded_at desc);

-- ────────────────────────────────────────────────────────────────────────────
-- 4. updated_at trigger (reuses the baseline function)
-- ────────────────────────────────────────────────────────────────────────────

drop trigger if exists trg_nonprofit_field_facts_updated_at on public.nonprofit_field_facts;
create trigger trg_nonprofit_field_facts_updated_at
  before update on public.nonprofit_field_facts
  for each row execute function public.update_updated_at_column();

-- ────────────────────────────────────────────────────────────────────────────
-- 5. Row Level Security: DEFAULT-DENY.
--
-- Posture mirrors the Mission Ledger read tables:
--   - READ  : team members of the nonprofit (and platform_admin). No anon read; this is org data, not
--             public, and it can mirror sensitive Mission Ledger fields, so it never gets a permissive
--             anon SELECT.
--   - WRITE : no INSERT / UPDATE / DELETE policy for app roles. The resolver runs server-side
--             (service-role / Edge), which bypasses RLS. App roles (anon, authenticated) therefore cannot
--             write field facts directly, which is the contract we want: a resolved winner is only ever
--             written by the precedence engine, never hand-set from the browser client.
-- Donor / non-member exclusion is implicit: no nonprofit_team row -> is_member_of_tenant() is false.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.nonprofit_field_facts enable row level security;

drop policy if exists nonprofit_field_facts_select on public.nonprofit_field_facts;
create policy nonprofit_field_facts_select on public.nonprofit_field_facts
  for select
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    or _internal.is_platform_admin()
  );

-- No INSERT / UPDATE / DELETE policy: writes are service-role / Edge only (resolver projection path). This
-- is intentional default-deny for app roles; see the table comment and section 5 above.

commit;
