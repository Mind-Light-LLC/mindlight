-- Build-plan 4.1: harden phil_memory_entries into the durable Memory Assertion atomic unit.
-- Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 3 (the Memory Assertion) and section 9 step 1.
--
-- ADDITIVE ONLY. This migration adds assertion columns the table lacks. It does NOT touch RLS,
-- existing policies, the dedup index, or any existing column. Existing writers are unaffected
-- (every new column is nullable or defaulted). Idempotent (add column if not exists).
--
-- What this adds (per spec section 3):
--   1. Bi-temporal validity: valid_from / valid_to / observed_at / recorded_at.
--      - valid_from / valid_to    = when the fact is true in the real world (open valid_to = current).
--      - observed_at              = when the source stated it.
--      - recorded_at              = when we ingested it (provenance time).
--   2. content_hash               = sha256 hex digest of `content`, for dedup + integrity.
--   3. provided_or_inferred       = the GDPR Art.20 + trust pivot: did the org PROVIDE the fact
--                                   or did an AI INFER it.
--
-- ------------------------------------------------------------------------------------------------
-- fingerprint vs content_hash (investigated 2026-06-17 against prod):
--   `fingerprint` is a GENERATED ALWAYS ... STORED column defined as
--     lower(btrim(regexp_replace(content, '\s+', ' ', 'g')))
--   i.e. it is the NORMALIZED CONTENT TEXT itself (lowercased, whitespace-collapsed, trimmed), used
--   by the unique live-dedup index idx_phil_memory_entries_fingerprint_live. It is NOT a hash; it is
--   the full normalized text (observed lengths 77-130 chars on real rows, not a fixed 64-char digest).
--   Therefore content_hash is a genuinely distinct, additive column: a fixed-width sha256 hex digest
--   of the raw content, suitable as the durable integrity hash and the cross-system dedup key the spec
--   calls for (section 3 integrity.contentHash, section 5 dedup-by-contentHash). We do NOT reuse or
--   repurpose `fingerprint`; the two coexist (fingerprint = case/whitespace-insensitive dedup within a
--   workspace; content_hash = exact-bytes integrity hash, portable across systems and the export).
--   The spec note "(fingerprint becomes content_hash)" is a conceptual rename of intent, not a column
--   drop: dropping the generated column would drop the live dedup index, so it is deferred and out of
--   scope for this additive foundation slice.
-- ------------------------------------------------------------------------------------------------
--
-- provided_or_inferred backfill rule (honest framing; never over-claim org-provided provenance):
--   We derive the label from the existing provenance signal, conservatively:
--     - 'inferred' when any AI / system-origin signal is present, i.e. when ANY of:
--         * structured_payload->>'source'  matches consolidation / extraction / phil / scout / inferred
--         * structured_payload->>'origin'  matches phil / scout / inferred / extracted
--         * any source_refs[].source       matches phil / consolidate / scout / extracted / inferred
--         * scope = 'assistant'            (agent-scoped memories are AI working memory, not org-stated)
--     - 'provided' ONLY when an explicit human/org-stated signal is present (source/origin matches
--       user / admin / stated / manual), AND no inferred signal is present.
--     - For rows with NO determinable signal, default to 'inferred'. This is the conservative choice:
--       it does NOT over-claim that the org provided the fact (which would wrongly widen the GDPR
--       Art.20 portable subset and overstate trust). A human can later relabel a row to 'provided'
--       once provenance is confirmed.
--   On the current prod data (7 rows) this resolves to: 5 episodic/assistant consolidation rows ->
--   'inferred' (explicit memory_consolidation signal); 2 semantic/nonprofit rows with empty
--   source_refs and no origin/source -> 'inferred' (conservative default, no provided signal).
--   The column is left NULLABLE with a CHECK constraint (no NOT NULL / no column default): future
--   writers MUST set it explicitly per assertion, so the absence of a value is a visible "writer did
--   not label this" signal rather than a silently-defaulted (and possibly wrong) 'provided'/'inferred'.
--   Going-forward writers (memory-capture, memory-promote, the resolver in slice 4.2) populate it.

-- 1) Bi-temporal validity columns (spec section 3 `temporal`).
alter table public.phil_memory_entries
  add column if not exists valid_from  timestamptz,
  add column if not exists valid_to    timestamptz,
  add column if not exists observed_at timestamptz,
  add column if not exists recorded_at timestamptz;

comment on column public.phil_memory_entries.valid_from is
  'Bi-temporal: when this fact became true in the real world. NULL until set; backfilled to created_at for existing rows.';
comment on column public.phil_memory_entries.valid_to is
  'Bi-temporal: when this fact stopped being true in the real world. NULL = open / currently valid. Superseding closes this; the row is never deleted (invalidate-don''t-delete).';
comment on column public.phil_memory_entries.observed_at is
  'Bi-temporal: when the source stated / observed the fact. Backfilled to created_at for existing rows.';
comment on column public.phil_memory_entries.recorded_at is
  'Bi-temporal: when Mind Light ingested the fact (provenance time). Backfilled to created_at for existing rows.';

-- Backfill bi-temporal for existing rows: valid_from = observed_at = recorded_at = created_at;
-- valid_to stays NULL (all existing rows are treated as currently-valid / open).
update public.phil_memory_entries
   set valid_from  = coalesce(valid_from,  created_at),
       observed_at = coalesce(observed_at, created_at),
       recorded_at = coalesce(recorded_at, created_at)
 where valid_from is null
    or observed_at is null
    or recorded_at is null;

-- 2) content_hash (spec section 3 `integrity.contentHash`; sha256 hex of `content`).
alter table public.phil_memory_entries
  add column if not exists content_hash text;

comment on column public.phil_memory_entries.content_hash is
  'sha256 hex digest of `content` (encode(digest(content, ''sha256''), ''hex'')). Durable integrity + cross-system dedup key. Distinct from `fingerprint` (a GENERATED normalized-content-text column used for the in-workspace live-dedup index). Going-forward writers populate this.';

-- Backfill content_hash for existing rows. pgcrypto is enabled on this project (verified 2026-06-17),
-- so digest() is available. `content` is NOT NULL, so every row gets a hash.
update public.phil_memory_entries
   set content_hash = encode(digest(content, 'sha256'), 'hex')
 where content_hash is null;

-- 3) provided_or_inferred (spec section 3; GDPR Art.20 + trust pivot). See the backfill rule above.
alter table public.phil_memory_entries
  add column if not exists provided_or_inferred text;

-- CHECK constraint (idempotent add): allow only the two valid labels (NULL permitted = not-yet-labeled).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'phil_memory_entries_provided_or_inferred_check'
      and conrelid = 'public.phil_memory_entries'::regclass
  ) then
    alter table public.phil_memory_entries
      add constraint phil_memory_entries_provided_or_inferred_check
      check (provided_or_inferred in ('provided', 'inferred'));
  end if;
end$$;

comment on column public.phil_memory_entries.provided_or_inferred is
  'GDPR Art.20 + trust pivot: did the org PROVIDE this fact (''provided'') or did an AI INFER it (''inferred''). Drives the portable-data subset on export and the provided-beats-inferred precedence in survivorship. NULLABLE on purpose: future writers MUST set it explicitly; a NULL means the writer did not label it (visible gap), never a silently-defaulted value. Backfilled conservatively (no-signal -> ''inferred''; never over-claim ''provided'').';

-- Backfill provided_or_inferred per the documented rule. Conservative: default 'inferred'.
update public.phil_memory_entries m
   set provided_or_inferred = case
         -- explicit org / human-stated signal (and no inferred signal) -> 'provided'
         when (
                coalesce(m.structured_payload->>'source', '') ~* '(user|admin|stated|manual)'
             or coalesce(m.structured_payload->>'origin', '') ~* '(user|admin|stated|manual)'
             or exists (
                  select 1
                  from jsonb_array_elements(
                         case when jsonb_typeof(m.source_refs) = 'array' then m.source_refs else '[]'::jsonb end
                       ) r
                  where coalesce(r->>'source', '') ~* '(user|admin|stated|manual)'
                )
              )
              and m.scope <> 'assistant'
              and not (
                coalesce(m.structured_payload->>'source', '') ~* '(consolidat|extract|infer|phil|scout)'
             or coalesce(m.structured_payload->>'origin', '') ~* '(consolidat|extract|infer|phil|scout)'
             or exists (
                  select 1
                  from jsonb_array_elements(
                         case when jsonb_typeof(m.source_refs) = 'array' then m.source_refs else '[]'::jsonb end
                       ) r
                  where coalesce(r->>'source', '') ~* '(consolidat|extract|infer|phil|scout)'
                )
              )
           then 'provided'
         -- everything else (AI/system signal, or no determinable signal) -> 'inferred' (conservative)
         else 'inferred'
       end
 where m.provided_or_inferred is null;
