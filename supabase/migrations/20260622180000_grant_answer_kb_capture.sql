-- Grant answer KB capture (Wave 4 data flywheel).
--
-- When a writer approves a Phil-drafted grant section, the approved text plus
-- its cited sources are captured back into nonprofit_knowledge_base with
-- provenance so the next grant can prefill from past answers. This migration
-- adds the two provenance/idempotency columns the capture path needs and a
-- unique index that makes re-approving the same section a no-op upsert.
--
-- Additive and idempotent only. No RLS change: nonprofit_knowledge_base already
-- has RLS enabled with team/owner select + team manage policies (baseline). A
-- captured answer is a PRIVATE operational store for the org's own grant
-- writing; it never affects the Verification Score or any trust/rank signal
-- (rows are written is_verified = false by the capture path).

-- ── provenance + idempotency columns ───────────────────────────────────────
-- source_type discriminates how a KB row was created (e.g. 'grant_answer',
-- 'grant_boilerplate'); source_ref points back at the originating record (the
-- grant section id for a captured answer). Existing rows keep NULLs.
alter table public.nonprofit_knowledge_base
  add column if not exists source_type text;

alter table public.nonprofit_knowledge_base
  add column if not exists source_ref uuid;

comment on column public.nonprofit_knowledge_base.source_type is
  'How this KB row was created: e.g. grant_answer (captured on section approve), grant_boilerplate. NULL for manually-authored rows.';
comment on column public.nonprofit_knowledge_base.source_ref is
  'Originating record id for captured rows (grant_application_sections.id for grant_answer). NULL for manually-authored rows.';

-- ── idempotency index ───────────────────────────────────────────────────────
-- Unique on (source_ref, source_type) so the capture upsert can dedupe: a
-- re-approved section updates its single captured row instead of inserting a
-- duplicate. Partial (source_ref is not null) so legacy/manual rows with NULL
-- source_ref are exempt from the constraint.
create unique index if not exists nonprofit_knowledge_base_source_ref_type_uidx
  on public.nonprofit_knowledge_base (source_ref, source_type)
  where source_ref is not null;

-- Recency/lookup index for the "Past Answers" library provider, which lists
-- captured answers for an org filtered by source_type and ordered by recency.
create index if not exists nonprofit_knowledge_base_np_source_type_idx
  on public.nonprofit_knowledge_base (nonprofit_id, source_type, created_at desc);
