-- file ingest: provenance for the vision tier
--
-- A model_vision transcription is a MODEL'S CLAIM about a page's pixels, not a
-- deterministic read of embedded text. The row must therefore be able to say
-- which model made the claim and what it cost, separately from the `model` and
-- `tokens` columns, which record the DERIVATION call (title/filing/facts) that
-- runs on the extracted text afterwards. One row can carry both spends: a
-- scanned PDF is transcribed by vision, then derived from, and folding both
-- into one column pair would lose whichever wrote second.
--
-- The vision daily budget counts rows by `extraction_tier = 'model_vision'`,
-- not by these columns, so they are provenance only.
--
-- Additive. `if not exists` because the parent table's migration
-- (20260811153115) is landed but not yet applied to prod; wherever these run,
-- they converge on the same shape.

-- Two statements rather than one comma-chained alter: the schema reference
-- scanner derives one declaration per add-column statement, and a column it
-- cannot see declared is a column no dependent cell can attest.
alter table public.workspace_file_extractions
  add column if not exists vision_model text;

alter table public.workspace_file_extractions
  add column if not exists vision_tokens integer;

comment on column public.workspace_file_extractions.vision_model is
  'Model that produced the transcription when extraction_tier = model_vision. The transcription is that model''s claim about the pages, and this column is its provenance.';

comment on column public.workspace_file_extractions.vision_tokens is
  'Total tokens the vision transcription spent. Separate from tokens, which records the derivation call.';
