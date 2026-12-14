-- Phil grant-writing playbooks: a versioned, auditable record of grant-writing
-- guidance Phil loads as read-only in-turn context (the Phil analog of a Claude
-- Code skill). The active version's body is injected into the aware-loop system
-- prompt as a SUBORDINATE preference, bounded and guardrail-wrapped, never
-- overriding identity or governance. With zero rows Phil behaves exactly as today.
--
-- v1 is platform-curated: the SAME guidance for every org (no nonprofit_id), the
-- way a Claude Code skill is shared. The slug + version columns reserve room for a
-- future per-org override without a breaking change. No donor, payment, or PII
-- data lives here; this is internal operating guidance.
--
-- RLS is enabled in this migration. Read is authenticated-only (internal guidance,
-- never anonymous public content). There is NO browser write policy: authoring is a
-- deferred slug and any future write path is platform-admin gated. The active row is
-- read in-turn by the Edge port over the service-role client (which bypasses RLS by
-- design); since this is platform-curated guidance, not org PII, there is no
-- tenant-isolation concern on that read.

create table if not exists public.phil_grant_playbooks (
  id uuid primary key default gen_random_uuid(),
  -- Stable skill id (e.g. 'grant-writing'). Reserves room for more curated skills.
  slug text not null,
  -- Monotonic version per slug (a new edit is a new version, the prior is retained).
  version integer not null,
  title text not null,
  -- The playbook guidance: the source the bounded in-turn inject reads from.
  body text not null,
  -- Exactly one active version per slug (enforced by the partial unique index below).
  is_active boolean not null default false,
  -- Audit: who authored this version (null for a seed / system insert).
  created_by uuid references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (slug, version)
);

-- One active version per slug: the in-turn load takes the single active row.
create unique index if not exists idx_phil_grant_playbooks_active_slug
  on public.phil_grant_playbooks (slug)
  where is_active;

-- Fast lookup of the active row by slug (the in-turn read path).
create index if not exists idx_phil_grant_playbooks_slug_active
  on public.phil_grant_playbooks (slug, is_active);

alter table public.phil_grant_playbooks enable row level security;

-- Read: authenticated users only (internal operating guidance, not public content).
-- No anon read. No browser write policy: authoring is deferred and platform-admin
-- gated; the in-turn read uses the service-role Edge client, which bypasses RLS.
drop policy if exists "Authenticated can read grant playbooks" on public.phil_grant_playbooks;
create policy "Authenticated can read grant playbooks"
  on public.phil_grant_playbooks for select to authenticated
  using (true);

comment on table public.phil_grant_playbooks is
  'Versioned, auditable grant-writing playbooks Phil loads as read-only in-turn context (the Phil analog of a skill). Platform-curated (same for every org) in v1; slug + version reserve room for a future per-org override. RLS: authenticated read only, no browser write; the active row is read in-turn by the service-role Edge client.';
