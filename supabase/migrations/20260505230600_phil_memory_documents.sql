-- Phil canonical memory document.
-- Gives teams one editable "what Mind Light knows about us" surface while
-- preserving phil_memory_entries as provenance, candidate, and retrieval rows.

CREATE TABLE IF NOT EXISTS public.phil_memory_documents (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'What Mind Light knows about us',
  scope text NOT NULL DEFAULT 'nonprofit',
  visibility text NOT NULL DEFAULT 'team',
  status text NOT NULL DEFAULT 'active',
  content text NOT NULL DEFAULT '',
  structured_sections jsonb NOT NULL DEFAULT '{}'::jsonb,
  compiled_from_entry_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  last_compiled_at timestamp with time zone,
  last_edited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  content_bytes bigint NOT NULL DEFAULT 0,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  entity_version bigint DEFAULT 1 NOT NULL,
  CONSTRAINT phil_memory_documents_pkey PRIMARY KEY (id),
  CONSTRAINT phil_memory_documents_scope_check CHECK (scope = ANY (ARRAY['nonprofit'::text, 'team'::text, 'user'::text])),
  CONSTRAINT phil_memory_documents_visibility_check CHECK (visibility = ANY (ARRAY['private'::text, 'team'::text, 'admins'::text])),
  CONSTRAINT phil_memory_documents_status_check CHECK (status = ANY (ARRAY['draft'::text, 'active'::text, 'archived'::text]))
);

COMMENT ON TABLE public.phil_memory_documents IS 'Canonical editable Phil memory document for a workspace; memory entries remain provenance and retrieval rows.';
COMMENT ON COLUMN public.phil_memory_documents.content IS 'Human-facing canonical document shown inline in Phil chat.';
COMMENT ON COLUMN public.phil_memory_documents.structured_sections IS 'Optional section map derived from the canonical document for UI and prompt shaping.';
COMMENT ON COLUMN public.phil_memory_documents.compiled_from_entry_ids IS 'Memory entry ids used to seed or refresh this document.';
COMMENT ON COLUMN public.phil_memory_documents.content_bytes IS 'UTF-8 byte weight of content + structured_sections JSON text; counted with Phil memory quota.';

CREATE UNIQUE INDEX IF NOT EXISTS idx_phil_memory_documents_one_active
ON public.phil_memory_documents(nonprofit_id, scope, visibility)
WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_phil_memory_documents_nonprofit_updated
ON public.phil_memory_documents(nonprofit_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.phil_memory_documents_set_content_bytes()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  payload_txt text;
BEGIN
  payload_txt := coalesce(NEW.structured_sections::text, '{}');
  NEW.content_bytes :=
    octet_length(coalesce(NEW.content, ''))::bigint + octet_length(payload_txt)::bigint;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_phil_memory_documents_content_bytes ON public.phil_memory_documents;

CREATE TRIGGER trg_phil_memory_documents_content_bytes
BEFORE INSERT OR UPDATE OF content, structured_sections ON public.phil_memory_documents
FOR EACH ROW
EXECUTE FUNCTION public.phil_memory_documents_set_content_bytes();

DROP TRIGGER IF EXISTS trigger_phil_memory_documents_updated_at ON public.phil_memory_documents;

CREATE TRIGGER trigger_phil_memory_documents_updated_at
BEFORE UPDATE ON public.phil_memory_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trigger_phil_memory_documents_entity_version ON public.phil_memory_documents;

CREATE TRIGGER trigger_phil_memory_documents_entity_version
BEFORE UPDATE ON public.phil_memory_documents
FOR EACH ROW
EXECUTE FUNCTION public.increment_entity_version();

CREATE OR REPLACE FUNCTION public.phil_memory_documents_enforce_quota()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  usage bigint;
  quota bigint;
  old_b bigint;
  new_b bigint;
BEGIN
  quota := public.phil_memory_resolve_quota_bytes(NEW.nonprofit_id);

  SELECT
    coalesce((
      SELECT sum(content_bytes)
      FROM public.phil_memory_entries
      WHERE nonprofit_id = NEW.nonprofit_id
        AND public.phil_memory_entries_count_toward_quota(status)
    ), 0)::bigint
    + coalesce((
      SELECT sum(content_bytes)
      FROM public.phil_memory_documents
      WHERE nonprofit_id = NEW.nonprofit_id
        AND status = 'active'
    ), 0)::bigint
  INTO usage;

  old_b := CASE WHEN TG_OP = 'UPDATE' AND OLD.status = 'active' THEN OLD.content_bytes ELSE 0 END;
  new_b := CASE WHEN NEW.status = 'active' THEN NEW.content_bytes ELSE 0 END;

  IF TG_OP = 'INSERT' THEN
    IF usage + new_b > quota THEN
      RAISE EXCEPTION 'memory_quota_exceeded'
        USING ERRCODE = '23514',
          HINT = 'phil_memory_quota',
          DETAIL = format('usage=%s incoming=%s quota=%s', usage, new_b, quota);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF (usage - old_b + new_b) > quota THEN
      RAISE EXCEPTION 'memory_quota_exceeded'
        USING ERRCODE = '23514',
          HINT = 'phil_memory_quota',
          DETAIL = format('usage=%s delta=%s quota=%s', usage, new_b - old_b, quota);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_phil_memory_documents_enforce_quota ON public.phil_memory_documents;

CREATE TRIGGER trg_phil_memory_documents_enforce_quota
BEFORE INSERT OR UPDATE OF content, structured_sections, status ON public.phil_memory_documents
FOR EACH ROW
EXECUTE FUNCTION public.phil_memory_documents_enforce_quota();

CREATE OR REPLACE FUNCTION public.phil_memory_quota_status(p_nonprofit_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  entries_usage bigint;
  documents_usage bigint;
  usage bigint;
  quota bigint;
  bc bigint;
  ba bigint;
  bap bigint;
BEGIN
  SELECT coalesce(sum(content_bytes), 0)::bigint INTO entries_usage
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id
    AND public.phil_memory_entries_count_toward_quota(status);

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO documents_usage
  FROM public.phil_memory_documents
  WHERE nonprofit_id = p_nonprofit_id
    AND status = 'active';

  usage := entries_usage + documents_usage;

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO bc
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id AND status = 'candidate';

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO ba
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id AND status = 'active';

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO bap
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id AND status = 'approved';

  quota := public.phil_memory_resolve_quota_bytes(p_nonprofit_id);

  RETURN jsonb_build_object(
    'usage_bytes', usage,
    'quota_bytes', quota,
    'remaining_bytes', greatest(0::bigint, quota - usage),
    'percent_used', CASE
      WHEN quota <= 0 THEN 0::numeric
      ELSE round((100.0 * usage::numeric / quota::numeric)::numeric, 2)
    END,
    'breakdown', jsonb_build_object(
      'candidate_bytes', bc,
      'active_bytes', ba,
      'approved_bytes', bap,
      'document_bytes', documents_usage
    )
  );
END;
$$;

ALTER TABLE public.phil_memory_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Team can read phil memory documents" ON public.phil_memory_documents;

CREATE POLICY "Team can read phil memory documents"
ON public.phil_memory_documents
FOR SELECT
USING (
  nonprofit_id IN (
    SELECT nt.nonprofit_id
    FROM public.nonprofit_team nt
    WHERE nt.profile_id = auth.uid()
  )
  AND (
    visibility = 'team'
    OR (
      visibility = 'admins'
      AND EXISTS (
        SELECT 1
        FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = phil_memory_documents.nonprofit_id
          AND nt.profile_id = auth.uid()
          AND nt.role IN ('owner', 'admin', 'executive_director')
      )
    )
    OR (
      visibility = 'private'
      AND EXISTS (
        SELECT 1
        FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = phil_memory_documents.nonprofit_id
          AND nt.profile_id = auth.uid()
          AND nt.role IN ('owner', 'admin', 'executive_director')
      )
    )
  )
);

DROP POLICY IF EXISTS "Operators can manage phil memory documents" ON public.phil_memory_documents;

CREATE POLICY "Operators can manage phil memory documents"
ON public.phil_memory_documents
USING (
  EXISTS (
    SELECT 1
    FROM public.nonprofit_team nt
    WHERE nt.nonprofit_id = phil_memory_documents.nonprofit_id
      AND nt.profile_id = auth.uid()
      AND nt.role IN ('owner', 'admin', 'executive_director')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.nonprofit_team nt
    WHERE nt.nonprofit_id = phil_memory_documents.nonprofit_id
      AND nt.profile_id = auth.uid()
      AND nt.role IN ('owner', 'admin', 'executive_director')
  )
);

GRANT ALL ON TABLE public.phil_memory_documents TO authenticated;
GRANT ALL ON TABLE public.phil_memory_documents TO service_role;

INSERT INTO public.phil_memory_documents (
  nonprofit_id,
  title,
  scope,
  visibility,
  status,
  content,
  structured_sections,
  compiled_from_entry_ids,
  last_compiled_at
)
SELECT
  e.nonprofit_id,
  'What Mind Light knows about us',
  'nonprofit',
  'team',
  'active',
  '# What Mind Light knows about us' || E'\n\n'
    || 'This document was compiled from approved Phil memory entries. Edit it to make the workspace truth clearer.' || E'\n\n'
    || coalesce(string_agg(
      '- ' || e.content,
      E'\n'
      ORDER BY e.pinned DESC, e.confidence DESC, e.updated_at DESC
    ), ''),
  jsonb_build_object(
    'compiledFrom', 'phil_memory_entries',
    'sections', jsonb_build_array(
      jsonb_build_object(
        'id', 'known_facts',
        'title', 'Known facts',
        'body', coalesce(string_agg(
          '- ' || e.content,
          E'\n'
          ORDER BY e.pinned DESC, e.confidence DESC, e.updated_at DESC
        ), '')
      )
    )
  ),
  array_agg(e.id ORDER BY e.pinned DESC, e.confidence DESC, e.updated_at DESC),
  timezone('utc'::text, now())
FROM public.phil_memory_entries e
WHERE e.status IN ('active', 'approved')
  AND e.visibility = 'team'
GROUP BY e.nonprofit_id
ON CONFLICT DO NOTHING;
