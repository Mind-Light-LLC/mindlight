-- file ingest: extraction record for uploaded workspace files
--
-- WHY THIS TABLE EXISTS
-- `phil-knowledge-indexer/sources.workspaceFiles.ts` can only fold a file's real
-- contents into Phil's corpus when it can read the bytes as text, and its
-- `isTextExtractable` admits only text/*, json, csv and xml. Everything else
-- (PDF, .docx, .xlsx) is indexed as a single metadata sentence saying the file
-- exists. Measured on prod 2026-08-11: 42 workspace-file chunks indexed, 39 with
-- real content, and the 3 misses are exactly the 3 PDFs. That 93 percent is an
-- artifact of a test corpus that is 28 text files; a real nonprofit uploads the
-- inverse.
--
-- This table records what was extracted from a file and, just as importantly,
-- HOW. `extraction_tier` is what lets the indexer keep its honest-framing rule
-- mechanical rather than aspirational: content is appended to the corpus only
-- when a tier that genuinely read bytes produced it, and `none` stays visibly
-- distinct from "not tried yet".
--
-- WHY A SEPARATE TABLE, NOT COLUMNS ON workspace_files
-- The indexer reads `workspace_files.updated_at` as `freshness`. Writing an
-- extraction onto the file row would bump that timestamp, present as a file
-- edit, and re-enqueue the file for indexing, which re-runs extraction. A
-- separate row breaks that loop. It also makes extraction re-runnable and gives
-- failures somewhere honest to live instead of a null column.
--
-- SECURITY
-- Mirrors the RLS shape already on `workspace_files`: separate per-verb policies
-- (never FOR ALL, per SEC-01) and the same membership predicate, with auth.uid()
-- wrapped in a subselect for the initplan optimization. `authenticated` gets
-- SELECT only; every write is service-role from the `file-ingest` Edge function,
-- so browser roles hold no INSERT / UPDATE / DELETE (SEC-06). No SECURITY
-- DEFINER function is created (SEC-02 unaffected).
--
-- Additive. Creates one table, its indexes and its policies. Nothing existing is
-- altered or dropped.

create table if not exists public.workspace_file_extractions (
  id uuid primary key default gen_random_uuid(),

  -- One extraction per file. The unique constraint is what makes the Edge
  -- function's upsert idempotent, so the direct call after upload and the
  -- reconciler sweep can both fire without forking the record.
  workspace_file_id uuid not null unique
    references public.workspace_files (id) on delete cascade,

  -- Denormalized from the file row so RLS and the indexer can filter without a
  -- join. `text` matches workspace_files.nonprofit_id, which is text and not
  -- uuid on this database (introspected, not assumed).
  nonprofit_id text not null,
  tenant_id text,

  -- How the text was obtained. This column is the honesty contract:
  --   text            already-readable types (text/*, json, csv, xml)
  --   ooxml           .docx / .xlsx / .pptx, unzipped and read from their XML
  --   pdf_textlayer   PDF carrying an embedded text layer
  --   model_vision    reserved for Wave 2; no writer in this cell
  --   none            every tier declined or failed; metadata sentence only
  extraction_tier text not null default 'none'
    check (extraction_tier in ('text', 'ooxml', 'pdf_textlayer', 'model_vision', 'none')),

  status text not null default 'pending'
    check (status in ('pending', 'succeeded', 'failed', 'unsupported')),

  extracted_text text,
  extracted_chars integer not null default 0 check (extracted_chars >= 0),

  -- True when the extractor hit its character ceiling. The indexer already
  -- appends its own truncation note; this records the fact at the source.
  truncated boolean not null default false,

  -- Reserved for Wave 2 (title, summary, key facts under a closed schema).
  -- Nothing in this cell writes it. Present now so Wave 2 needs no migration on
  -- a table the indexer will already be reading in production.
  derived jsonb,

  -- Cost and provenance, for the tiers that spend money. Null for the free ones.
  model text,
  tokens integer,

  error text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Row contract (docs/engineering/DATA_CONTRACT.md): every public.* row carries
  -- a soft-delete column so RLS, audit and warehouse CDC behave uniformly. The
  -- FK above already cascades when the file itself is deleted, so this exists
  -- for retracting an extraction WITHOUT deleting the file, which is what a bad
  -- extraction needs: the file stays, its text stops feeding the corpus.
  deleted_at timestamptz
);

comment on table public.workspace_file_extractions is
  'Text extracted from an uploaded workspace file, plus HOW it was extracted. One row per file. Read by phil-knowledge-indexer to decide whether real content may be folded into Phil corpus; extraction_tier = none means metadata sentence only.';

comment on column public.workspace_file_extractions.extraction_tier is
  'How the text was obtained. Cheapest tiers first: text, ooxml, pdf_textlayer are free; model_vision is reserved for Wave 2; none means nothing readable was produced and the indexer must not append content.';

comment on column public.workspace_file_extractions.derived is
  'Reserved for Wave 2 closed-schema derivation (title, summary, key facts). No writer in the extraction spine cell.';

-- The indexer looks the extraction up by file id; the unique constraint above
-- already indexes that. This one serves the reconciler sweep and any per-org
-- read.
create index if not exists idx_workspace_file_extractions_nonprofit
  on public.workspace_file_extractions (nonprofit_id, created_at desc);

-- Partial index for the reconciler: find work that never finished.
create index if not exists idx_workspace_file_extractions_unfinished
  on public.workspace_file_extractions (created_at)
  where status in ('pending', 'failed') and deleted_at is null;

alter table public.workspace_file_extractions enable row level security;

-- Read: same membership predicate as `workspace_files` SELECT, verbatim. A user
-- who cannot see the file cannot see what was extracted from it.
drop policy if exists "Team can read workspace file extractions"
  on public.workspace_file_extractions;
create policy "Team can read workspace file extractions"
  on public.workspace_file_extractions
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

-- No INSERT / UPDATE / DELETE policy for `authenticated` on purpose. Writes are
-- service-role only, from the file-ingest Edge function, which re-derives the
-- org from the file row server-side and never trusts a body-supplied id.

-- `public.update_updated_at_column()` is the function `workspace_files` itself
-- uses (introspected via pg_get_triggerdef, not assumed from the trigger name).
-- Schema-qualified because `storage` defines a same-named function.
drop trigger if exists set_workspace_file_extractions_updated_at
  on public.workspace_file_extractions;
create trigger set_workspace_file_extractions_updated_at
  before update on public.workspace_file_extractions
  for each row
  execute function public.update_updated_at_column();
