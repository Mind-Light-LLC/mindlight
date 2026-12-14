-- Public org context consent columns for Discovery Map workspace integration.
-- Allows nonprofits to opt-in to sharing workspace context publicly and
-- curate which Phil memory entries appear in public org snapshots.

-- 1. Nonprofit-level opt-in for public context sharing
ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS public_context_enabled boolean NOT NULL DEFAULT false;

-- 2. Per-memory-entry flag for public shareability
ALTER TABLE public.phil_memory_entries
  ADD COLUMN IF NOT EXISTS public_shareable boolean NOT NULL DEFAULT false;

-- 3. Discovery Map tab settings (map sidebar summary + service geography)
ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS map_sidebar_summary text;

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS service_geography text DEFAULT 'local';
