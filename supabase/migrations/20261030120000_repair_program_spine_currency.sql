-- 20261030120000_repair_program_spine_currency.sql
--
-- Repair program spines whose budget currency was wrongly stamped 'USD'.
--
-- Commit 3a3d7f8 ("feat: format workspace money from the org country, not
-- silent USD") wired the spine currency to derive from the owning org's
-- jurisdiction, but never joined nonprofits(jurisdiction_code, country) into
-- the nonprofit_programs queries that build the spine. nonprofit_programs has
-- no jurisdiction columns (they live on public.nonprofits), so the lookup
-- always received null and every spine fell back to 'USD'. The first spine
-- write then stamped that 'USD' into
-- workspace_config.program_spine_v1.budget.currency, and the stored-currency
-- branch short-circuits the (now-fixed) lookup forever: even after the query
-- join lands, a spine already stamped 'USD' keeps reading 'USD'.
--
-- This one-time, idempotent backfill clears the wrongly-stamped 'USD' from the
-- program spines of non-US orgs, so the jurisdiction lookup (now fed by the
-- join) re-derives the correct currency on the next read and the next spine
-- edit persists it. US orgs keep 'USD' (correct). A non-USD currency already
-- stored for a non-US org is left untouched: it is either correct or a
-- deliberate override.
--
-- Additive: no schema change, no policy change, no RLS change. Idempotent: the
-- WHERE filter only matches rows whose stored currency is still 'USD', so a
-- second run is a no-op. Remote apply is human-gated; landing this file on
-- release does not apply it.
--
-- Follows the pattern of 20260825015000_stamp_jurisdiction_code.sql: the side
-- effects that normally ride a nonprofit_programs UPDATE (audit blobs, search
-- upserts, knowledge reindex enqueue, stale-artifact marking) are disabled
-- inside the transaction so this metadata-only repair does not flood the audit
-- log, rebuild search documents, enqueue knowledge reindex jobs, or mark
-- every published artifact stale. The stale-artifacts trigger only marks stale
-- on a spineRevision bump, and this UPDATE does not bump the revision, but it
-- is disabled too so the trigger body never runs over the batch.

begin;

alter table public.nonprofit_programs disable trigger tr_audit_slim_programs;
alter table public.nonprofit_programs disable trigger trg_search_sync_program;
alter table public.nonprofit_programs disable trigger trg_knowledge_index_programs;
alter table public.nonprofit_programs disable trigger trg_program_spine_stale_artifacts;

update public.nonprofit_programs p
   set workspace_config =
         jsonb_set(
           p.workspace_config,
           '{program_spine_v1,budget,currency}',
           'null'::jsonb,
           true
         )
  from public.nonprofits np
 where p.nonprofit_id = np.id
   and coalesce(np.jurisdiction_code, np.country) ~ '^[A-Z]{2}$'
   and coalesce(np.jurisdiction_code, np.country) is distinct from 'US'
   and p.workspace_config #>> '{program_spine_v1,budget,currency}' = 'USD';

alter table public.nonprofit_programs enable trigger tr_audit_slim_programs;
alter table public.nonprofit_programs enable trigger trg_search_sync_program;
alter table public.nonprofit_programs enable trigger trg_knowledge_index_programs;
alter table public.nonprofit_programs enable trigger trg_program_spine_stale_artifacts;

commit;
